use aes_gcm::{
    aead::{Aead, KeyInit, OsRng},
    Aes256Gcm, Nonce,
};
use argon2::{Algorithm, Argon2, Params, Version};
use rand::RngCore;
use std::sync::Mutex;
use zeroize::{Zeroize, ZeroizeOnDrop};

use crate::error::{AppError, AppResult};

pub const SALT_LEN: usize = 16;
pub const KEY_LEN: usize = 32;
pub const NONCE_LEN: usize = 12;

/// 内存中的敏感 256-bit 密钥包装，Drop 时自动清零
#[derive(Clone, Zeroize, ZeroizeOnDrop)]
pub struct SecretKey([u8; KEY_LEN]);

impl SecretKey {
    pub fn from_bytes(bytes: [u8; KEY_LEN]) -> Self {
        Self(bytes)
    }

    pub fn as_bytes(&self) -> &[u8; KEY_LEN] {
        &self.0
    }

    pub fn generate() -> Self {
        let mut bytes = [0u8; KEY_LEN];
        OsRng.fill_bytes(&mut bytes);
        Self(bytes)
    }
}

/// 驻留在 Rust 后端内存中的保险库解锁状态，前端永不持有 DEK
pub struct VaultState {
    dek: Mutex<Option<SecretKey>>,
}

impl Default for VaultState {
    fn default() -> Self {
        Self {
            dek: Mutex::new(None),
        }
    }
}

impl VaultState {
    pub fn set_unlocked(&self, dek: SecretKey) {
        let mut guard = self.dek.lock().expect("vault state mutex poisoned");
        *guard = Some(dek);
    }

    pub fn lock(&self) {
        let mut guard = self.dek.lock().expect("vault state mutex poisoned");
        if let Some(mut key) = guard.take() {
            key.zeroize();
        }
    }

    pub fn is_unlocked(&self) -> bool {
        let guard = self.dek.lock().expect("vault state mutex poisoned");
        guard.is_some()
    }

    pub fn with_dek<F, T>(&self, f: F) -> AppResult<T>
    where
        F: FnOnce(&SecretKey) -> AppResult<T>,
    {
        let guard = self.dek.lock().expect("vault state mutex poisoned");
        let dek = guard.as_ref().ok_or(AppError::VaultLocked)?;
        f(dek)
    }
}

pub fn generate_salt() -> [u8; SALT_LEN] {
    let mut salt = [0u8; SALT_LEN];
    OsRng.fill_bytes(&mut salt);
    salt
}

/// 使用 Argon2id 从主密码与随机盐值派生 256-bit KEK
pub fn derive_kek(master_password: &str, salt: &[u8]) -> AppResult<SecretKey> {
    if salt.len() < 8 {
        return Err(AppError::Crypto("盐值长度无效".into()));
    }
    // 均衡性能与安全性：64 MiB 内存、3 次迭代、1 并行
    let params = Params::new(64 * 1024, 3, 1, Some(KEY_LEN))
        .map_err(|e| AppError::Crypto(format!("Argon2 参数初始化失败: {e}")))?;
    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);

    let mut out = [0u8; KEY_LEN];
    argon2
        .hash_password_into(master_password.as_bytes(), salt, &mut out)
        .map_err(|e| AppError::Crypto(format!("密钥派生失败: {e}")))?;

    Ok(SecretKey::from_bytes(out))
}

/// AES-256-GCM 加密，返回 (密文, 96-bit 随机 Nonce)
pub fn encrypt_bytes(key: &SecretKey, plaintext: &[u8]) -> AppResult<(Vec<u8>, [u8; NONCE_LEN])> {
    let cipher = Aes256Gcm::new_from_slice(key.as_bytes())
        .map_err(|e| AppError::Crypto(format!("创建加密器失败: {e}")))?;

    let mut nonce_bytes = [0u8; NONCE_LEN];
    OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);

    let ciphertext = cipher
        .encrypt(nonce, plaintext)
        .map_err(|e| AppError::Crypto(format!("加密失败: {e}")))?;

    Ok((ciphertext, nonce_bytes))
}

/// AES-256-GCM 解密
pub fn decrypt_bytes(key: &SecretKey, ciphertext: &[u8], nonce_bytes: &[u8]) -> AppResult<Vec<u8>> {
    if nonce_bytes.len() != NONCE_LEN {
        return Err(AppError::Crypto("Nonce 长度无效".into()));
    }
    let cipher = Aes256Gcm::new_from_slice(key.as_bytes())
        .map_err(|e| AppError::Crypto(format!("创建解密器失败: {e}")))?;
    let nonce = Nonce::from_slice(nonce_bytes);

    cipher
        .decrypt(nonce, ciphertext)
        .map_err(|_| AppError::InvalidPassword)
}

/// 使用 KEK 包裹 (加密) 数据加密密钥 DEK
pub fn wrap_dek(kek: &SecretKey, dek: &SecretKey) -> AppResult<(Vec<u8>, [u8; NONCE_LEN])> {
    encrypt_bytes(kek, dek.as_bytes())
}

/// 使用 KEK 解包 (解密并校验) 数据加密密钥 DEK
pub fn unwrap_dek(kek: &SecretKey, wrapped_dek: &[u8], nonce: &[u8]) -> AppResult<SecretKey> {
    let mut raw = decrypt_bytes(kek, wrapped_dek, nonce)?;
    if raw.len() != KEY_LEN {
        raw.zeroize();
        return Err(AppError::Crypto("DEK 长度异常".into()));
    }
    let mut arr = [0u8; KEY_LEN];
    arr.copy_from_slice(&raw);
    raw.zeroize();
    Ok(SecretKey::from_bytes(arr))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_wrap_unwrap_dek_roundtrip() {
        let salt = generate_salt();
        let kek = derive_kek("StrongPass!123", &salt).unwrap();
        let dek = SecretKey::generate();

        let (wrapped, nonce) = wrap_dek(&kek, &dek).unwrap();
        let unwrapped = unwrap_dek(&kek, &wrapped, &nonce).unwrap();
        assert_eq!(dek.as_bytes(), unwrapped.as_bytes());

        let wrong_kek = derive_kek("WrongPass!999", &salt).unwrap();
        assert!(unwrap_dek(&wrong_kek, &wrapped, &nonce).is_err());
    }

    #[test]
    fn test_encrypt_decrypt_roundtrip() {
        let dek = SecretKey::generate();
        let secret = "sk-keyfolio-super-secret-password";
        let (ct, nonce) = encrypt_bytes(&dek, secret.as_bytes()).unwrap();
        let pt = decrypt_bytes(&dek, &ct, &nonce).unwrap();
        assert_eq!(String::from_utf8(pt).unwrap(), secret);
    }
}
