package sg.edu.nus.iss.cats.enums;

// 登录入口只有 Staff 和 Admin；经理也通过 Staff 入口登录。
// Login has only Staff and Admin entrances; managers also use the Staff entrance.
public enum LoginMode {
    STAFF,
    ADMIN
}
