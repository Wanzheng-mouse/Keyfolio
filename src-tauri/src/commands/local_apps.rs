use serde::{Deserialize, Serialize};
use std::process::Command;

use crate::crypto::VaultState;
use crate::error::{AppError, AppResult};
use tauri::State;

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledApp {
    pub name: String,
    pub exe_path: String,
    pub icon_data_url: Option<String>,
}

/// 扫描本机开始菜单与桌面快捷方式，提取真实软件名称、路径与原生 PNG 图标
#[tauri::command]
pub async fn scan_installed_apps(vault: State<'_, VaultState>) -> AppResult<Vec<InstalledApp>> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }

    let result = tauri::async_runtime::spawn_blocking(|| -> AppResult<Vec<InstalledApp>> {
        let ps_script = r#"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Drawing

$dirs = @(
  "$env:APPDATA\Microsoft\Windows\Start Menu\Programs",
  "$env:ProgramData\Microsoft\Windows\Start Menu\Programs",
  [Environment]::GetFolderPath("Desktop"),
  "$env:PUBLIC\Desktop"
) | Where-Object { Test-Path $_ } | Select-Object -Unique

$shell = New-Object -ComObject WScript.Shell
$seenNames = @{}
$byTarget = @{}

foreach ($dir in $dirs) {
  Get-ChildItem -Path $dir -Filter "*.lnk" -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
    $name = $_.BaseName.Trim()
    if (-not $name) { return }
    if ($name -match '(?i)(uninstall|卸载|更新|update|help|帮助|readme|manual|文档|网站|修复|repair|website|command prompt|powershell|idle|documentation)') { return }

    $sc = $shell.CreateShortcut($_.FullName)
    $target = $sc.TargetPath
    if (-not $target -or -not ($target.ToLower().EndsWith('.exe')) -or -not (Test-Path $target)) { return }
    if ($target -match '(?i)(unins|uninst|cmd\.exe|powershell\.exe|explorer\.exe|msiexec\.exe|rundll32\.exe)') { return }

    $targetKey = [System.IO.Path]::GetFullPath($target).ToLower()
    $nameKey = $name.ToLower()
    $isChinese = $name -match '[\u4e00-\u9fa5]'

    # 同一 exe 若已有快捷方式，优先保留中文名（如保留「抖音」而丢弃「douyin」）
    if ($byTarget.ContainsKey($targetKey)) {
      $existing = $byTarget[$targetKey]
      $existingIsChinese = $existing.name -match '[\u4e00-\u9fa5]'
      if ($isChinese -and -not $existingIsChinese) {
        $existing.name = $name
      }
      return
    }

    if ($seenNames.ContainsKey($nameKey)) { return }
    $seenNames[$nameKey] = $true

    $iconUrl = $null
    try {
      $icon = [System.Drawing.Icon]::ExtractAssociatedIcon($target)
      if ($icon) {
        $bmp = $icon.ToBitmap()
        $ms = New-Object System.IO.MemoryStream
        $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
        $b64 = [Convert]::ToBase64String($ms.ToArray())
        $iconUrl = "data:image/png;base64,$b64"
        $ms.Dispose()
        $bmp.Dispose()
        $icon.Dispose()
      }
    } catch {}

    $byTarget[$targetKey] = [PSCustomObject]@{
      name = $name
      exePath = $target
      iconDataUrl = $iconUrl
    }
  }
}

$sorted = $byTarget.Values | Sort-Object -Property name
if ($sorted.Count -eq 0) {
  Write-Output "[]"
} else {
  $sorted | ConvertTo-Json -Compress -Depth 3
}
"#;

        #[cfg(target_os = "windows")]
        let output = {
            use std::os::windows::process::CommandExt;
            const CREATE_NO_WINDOW: u32 = 0x08000000;
            Command::new("powershell")
                .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", ps_script])
                .creation_flags(CREATE_NO_WINDOW)
                .output()?
        };

        #[cfg(not(target_os = "windows"))]
        let output = Command::new("powershell")
            .args(["-NoProfile", "-Command", ps_script])
            .output()?;

        if !output.status.success() {
            let stderr = String::from_utf8_lossy(&output.stderr);
            return Err(AppError::Crypto(format!("扫描本机软件失败: {stderr}")));
        }

        let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
        if stdout.is_empty() || stdout == "[]" {
            return Ok(vec![]);
        }

        // ConvertTo-Json 在仅 1 个对象时输出 {} 而非 [{}]
        let parsed: Vec<InstalledApp> = if stdout.starts_with('[') {
            serde_json::from_str(&stdout)
                .map_err(|e| AppError::Crypto(format!("解析软件列表失败: {e}")))?
        } else {
            let single: InstalledApp = serde_json::from_str(&stdout)
                .map_err(|e| AppError::Crypto(format!("解析软件列表失败: {e}")))?;
            vec![single]
        };

        Ok(parsed)
    })
    .await
    .map_err(|e| AppError::Crypto(format!("扫描任务异常: {e}")))??;

    Ok(result)
}

/// 启动本地已安装的 .exe 软件
#[tauri::command]
pub async fn launch_local_app(exe_path: String, vault: State<'_, VaultState>) -> AppResult<()> {
    if !vault.is_unlocked() {
        return Err(AppError::VaultLocked);
    }
    let trimmed = exe_path.trim();
    if trimmed.is_empty() || !std::path::Path::new(trimmed).exists() {
        return Err(AppError::Validation("未找到本地程序文件".into()));
    }
    Command::new(trimmed)
        .spawn()
        .map_err(|e| AppError::Crypto(format!("启动本地软件失败: {e}")))?;
    Ok(())
}
