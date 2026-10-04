package sg.edu.nus.iss.cats.service;

import java.util.List;
import java.util.Set;
import java.math.BigDecimal;
import java.time.*;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.service.model.*;

public interface PublicHolidayService {
    // 管理员查询全部公共假期记录，用于维护假期日历。
    // Let an admin list all public holiday records for calendar maintenance.
    List<PublicHoliday> getAllHolidays();
    // 登录后查询与起止日期区间相交的假期，包含区间开始前已开始但仍未结束的假期。
    // Return holidays overlapping an inclusive date range after authentication, including holidays that began earlier but are still in progress.
    List<PublicHoliday> getHolidaysInPeriod(LocalDate start, LocalDate end);
    // 管理员新增假期；比较修改前后的历史课程天数和起止日工作日属性，若发生改变则回滚，保证原额度可还原。
    // Let an admin add a holiday; roll back if historical training-day counts or endpoint working-day flags change, preserving reproducible reservations.
    PublicHoliday createHoliday(String name, LocalDate start, Integer duration);
    // 管理员修改假期名称、开始日和持续天数；若改变既有申请的天数或起止日工作日属性，则回滚全部修改。
    // Let an admin edit a holiday's name, start and duration; roll back if existing applications' charged days or endpoint working-day flags change.
    PublicHoliday updateHoliday(Long holidayId, String name, LocalDate start, Integer duration);
    // 管理员删除假期；若删除会改变既有申请的培训天数或起止日工作日属性，则事务回滚并保留原假期。
    // Let an admin delete a holiday; roll back and retain it if the deletion changes existing applications' charged days or endpoint working-day flags.
    void deleteHoliday(Long holidayId);
}
