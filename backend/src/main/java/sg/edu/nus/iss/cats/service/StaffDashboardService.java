package sg.edu.nus.iss.cats.service;

import sg.edu.nus.iss.cats.service.model.StaffDashboard;

public interface StaffDashboardService {
    // 获取当前 Staff 会话的个人首页数据，不接受前端传入的员工 ID。
    // Read the current Staff session's home data without accepting a client-supplied employee ID.
    StaffDashboard getMyDashboard();
}
