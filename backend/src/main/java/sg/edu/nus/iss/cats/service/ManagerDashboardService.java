package sg.edu.nus.iss.cats.service;

import sg.edu.nus.iss.cats.service.model.ManagerDashboard;

public interface ManagerDashboardService {
    // 查询当前经理直属团队的首页数据，不接收前端指定的经理身份。
    // Read the current manager's direct-team dashboard without a browser-supplied manager identity.
    ManagerDashboard getDashboard();
}
