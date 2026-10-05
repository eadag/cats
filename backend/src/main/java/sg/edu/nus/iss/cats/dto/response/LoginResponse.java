package sg.edu.nus.iss.cats.dto.response;

import sg.edu.nus.iss.cats.enums.LoginMode;

// 返回登录结果、已确认的入口及审批菜单标记；失败时入口为 null，不暴露密码或会话标识。
// Return the login result, verified entrance and approval-menu flag; failures have a null entrance and expose no password or session ID.
public record LoginResponse(boolean valid, String message, LoginMode loginMode, boolean canApprove) {}
