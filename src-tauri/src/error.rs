use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Error)]
pub enum AppError {
    #[error("数据库错误: {0}")]
    Database(#[from] rusqlite::Error),

    #[error("加密引擎错误: {0}")]
    Crypto(String),

    #[error("保险库已锁定，请先解锁")]
    VaultLocked,

    #[error("保险库尚未初始化，请先设置主密码")]
    VaultNotInitialized,

    #[error("保险库已初始化")]
    VaultAlreadyInitialized,

    #[error("主密码错误，请重试")]
    InvalidPassword,

    #[error("参数校验失败: {0}")]
    Validation(String),

    #[error("IO 错误: {0}")]
    Io(#[from] std::io::Error),
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

pub type AppResult<T> = Result<T, AppError>;
