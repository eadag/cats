package sg.edu.nus.iss.cats.dto.response;

import java.util.List;
import sg.edu.nus.iss.cats.service.model.StaffDashboard;

// 使用只读值对象组成响应，不直接序列化数据库实体。
// Compose the response from read-only value objects instead of database entities.
public record StaffDashboardResponse(String fullName, String jobTitle, String designationName,
        StaffDashboard.Allowance allowance, List<StaffDashboard.Training> applications,
        List<StaffDashboard.Claim> claims) {
    // 将业务查询结果转换为首页 API 响应。
    // Convert the business query result to the home API response.
    public static StaffDashboardResponse from(StaffDashboard data) {
        return new StaffDashboardResponse(data.fullName(), data.jobTitle(), data.designationName(),
            data.allowance(), data.applications(), data.claims());
    }
}
