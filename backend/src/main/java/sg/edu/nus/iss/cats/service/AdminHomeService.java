package sg.edu.nus.iss.cats.service;

import sg.edu.nus.iss.cats.service.model.AdminHome;

public interface AdminHomeService {
    // 返回管理员可见的全公司只读首页汇总。
    // Return the organisation-wide read-only home summary for an administrator.
    AdminHome getHome();
}
