package sg.edu.nus.iss.cats.dto.response;

// 只返回当前员工累计奖励，不暴露其他员工或申请信息。
// Return only the current employee's total without exposing other employees or applications.
public record EarnedLightningResponse(long total) {}
