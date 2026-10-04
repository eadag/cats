package sg.edu.nus.iss.cats.service.impl;

import java.util.*;
import java.math.BigDecimal;
import java.time.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Isolation;
import sg.edu.nus.iss.cats.service.validation.TrainingCalendarGuard;
import sg.edu.nus.iss.cats.service.validation.TrainingCalendarGuard.CalendarSnapshot;
import jakarta.persistence.EntityNotFoundException;
import sg.edu.nus.iss.cats.entity.*;
import sg.edu.nus.iss.cats.enums.*;
import sg.edu.nus.iss.cats.repository.*;
import sg.edu.nus.iss.cats.service.*;
import sg.edu.nus.iss.cats.service.support.*;

@Service
@Transactional(readOnly = true)
public class PublicHolidayServiceImpl implements PublicHolidayService {
    private final PublicHolidayRepository holidays;
    private final ServiceAccess access;
    private final TrainingCalendarGuard calendarGuard;

    // 通过构造器接收并保存所需的 Repository 或辅助组件，供假期维护及历史培训天数保护使用；依赖由 Spring 注入。
    // Receive and retain the repositories or helpers needed for holiday maintenance and historical training-day protection; Spring supplies these dependencies.
    public PublicHolidayServiceImpl(PublicHolidayRepository holidays, ServiceAccess access, TrainingCalendarGuard calendarGuard) {
        this.holidays = holidays;
        this.access = access;
        this.calendarGuard = calendarGuard;
    }

    // 管理员查询全部公共假期记录，用于维护假期日历。
    // Let an admin list all public holiday records for calendar maintenance.
    @Override
    public List<PublicHoliday> getAllHolidays() { access.admin(); return holidays.findAll(); }
    // 登录后查询与起止日期区间相交的假期，包含区间开始前已开始但仍未结束的假期。
    // Return holidays overlapping an inclusive date range after authentication, including holidays that began earlier but are still in progress.
    @Override
    public List<PublicHoliday> getHolidaysInPeriod(LocalDate start, LocalDate end) {
        access.current();
        if (start == null || end == null || end.isBefore(start)) throw new IllegalArgumentException("Invalid date range");
        List<PublicHoliday> result = new ArrayList<>();
        for (PublicHoliday item : holidays.findByHolidayStartDateLessThanEqualOrderByHolidayStartDateAsc(end)) {
            LocalDate holidayEnd = item.getHolidayStartDate().plusDays(item.getHolidayDuration() - 1L);
            if (!holidayEnd.isBefore(start)) result.add(item);
        }
        return result;
    }
    // 管理员新增假期；比较修改前后的历史课程天数和起止日工作日属性，若发生改变则回滚，保证原额度可还原。
    // Let an admin add a holiday; roll back if historical training-day counts or endpoint working-day flags change, preserving reproducible reservations.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public PublicHoliday createHoliday(String name, LocalDate start, Integer duration) {
        access.admin(); validateDates(start, duration);
        List<CalendarSnapshot> previous = calendarGuard.capture();
        PublicHoliday holiday = holidays.saveAndFlush(new PublicHoliday(name, start, duration));
        calendarGuard.requireUnchanged(previous);
        return holiday;
    }
    // 管理员修改假期名称、开始日和持续天数；若改变既有申请的天数或起止日工作日属性，则回滚全部修改。
    // Let an admin edit a holiday's name, start and duration; roll back if existing applications' charged days or endpoint working-day flags change.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public PublicHoliday updateHoliday(Long holidayId, String name, LocalDate start, Integer duration) {
        access.admin(); validateDates(start, duration); PublicHoliday holiday = find(holidayId);
        List<CalendarSnapshot> previous = calendarGuard.capture();
        holiday.setHolidayName(name); holiday.setHolidayStartDate(start); holiday.setHolidayDuration(duration);
        holidays.saveAndFlush(holiday);
        calendarGuard.requireUnchanged(previous);
        return holiday;
    }
    // 管理员删除假期；若删除会改变既有申请的培训天数或起止日工作日属性，则事务回滚并保留原假期。
    // Let an admin delete a holiday; roll back and retain it if the deletion changes existing applications' charged days or endpoint working-day flags.
    @Override
    @Transactional(isolation = Isolation.SERIALIZABLE)
    public void deleteHoliday(Long holidayId) {
        access.admin(); PublicHoliday holiday = find(holidayId);
        List<CalendarSnapshot> previous = calendarGuard.capture();
        holidays.delete(holiday);
        holidays.flush();
        calendarGuard.requireUnchanged(previous);
    }
    // 校验 ID 并查询公共假期记录，不存在时抛出异常，供本类业务方法复用。
    // Validate the ID and load the public holiday record or fail if missing, for reuse by this service.
    private PublicHoliday find(Long id) {
        ServiceChecks.id(id, "Holiday ID"); return ServiceChecks.found(holidays.findById(id), "Public holiday");
    }
    // 校验假期开始日期非空、持续天数在 1 到 366 之间，并尝试推算结束日以检查日期是否越界。
    // Require a start date and duration from 1 to 366 days, then derive the end date to detect an out-of-range date.
    private void validateDates(LocalDate start, Integer duration) {
        if (start == null || duration == null || duration <= 0 || duration > 366)
            throw new IllegalArgumentException("Holiday start date and a duration from 1 to 366 are required");
        start.plusDays(duration - 1L);
    }

}
