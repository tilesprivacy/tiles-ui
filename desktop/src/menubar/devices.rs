use super::sessions;
use serde_json::json;
use tauri::AppHandle;

#[derive(serde::Deserialize, serde::Serialize)]
pub struct LinkedDevice {
    pub user_id: String,
    pub username: Option<String>,
}

#[tauri::command]
pub async fn linked_devices() -> Result<Vec<LinkedDevice>, String> {
    #[derive(serde::Deserialize)]
    struct Response {
        data: Vec<LinkedDevice>,
    }
    let response = super::remote::post("peers/list-linked-devices", json!({})).await?;
    let body = response.text().await.map_err(|e| e.to_string())?;
    serde_json::from_str::<Response>(&body)
        .map(|response| response.data)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn sync_device(app: AppHandle, did: String) -> Result<(), String> {
    super::remote::post("net/start-network", json!({})).await?;
    super::remote::post("net/sync-with-device", json!({"handle": did})).await?;
    sessions::refresh(&app).await;
    Ok(())
}

#[tauri::command]
pub async fn revoke_device(did: String) -> Result<(), String> {
    super::remote::post("peers/revoke", json!({"peer_did": did})).await?;
    Ok(())
}
