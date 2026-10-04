package sg.edu.nus.iss.cats.dto.response;

// 返回登录是否成功及简短提示，不返回密码、密码哈希或 Session ID。
// Return the login outcome and a short message without passwords, hashes or session IDs.
public record LoginResponse(boolean valid, String message) {}
