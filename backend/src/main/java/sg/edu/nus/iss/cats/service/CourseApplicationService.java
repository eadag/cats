package sg.edu.nus.iss.cats.service;

import sg.edu.nus.iss.cats.service.model.PersonalApplicationRecord;
import sg.edu.nus.iss.cats.service.model.TeamApplicationRecord;
import java.util.List;
import java.util.Map;
import sg.edu.nus.iss.cats.entity.CourseApplication;
import sg.edu.nus.iss.cats.enums.ApplicationStatus;

public interface CourseApplicationService {
    // 当前登录员工在各入口读取相同的个人累计奖励。
    // Read the same personal cumulative reward in every entrance for the signed-in employee.
    long getMyEarnedLightning();

    // 管理入口查看全公司申请，不赋予审批或代申请权限。
    // List organisation-wide applications in the Admin entrance without granting review or submission rights.
    List<CourseApplication> getAllApplications();

    // 读取当前经理直属团队的申请详情和原审批决定，不接受外部经理 ID。
    // Read direct-team application details and original review decisions without accepting an external manager ID.
    List<TeamApplicationRecord> getTeamApplicationRecords();

    // 查询本人申请列表需要的课程详情，不接受外部员工 ID。
    // Read course details for personal applications without accepting an external employee ID.
    List<PersonalApplicationRecord> getMyApplicationRecords();

    // 查询当前员工或经理自己的全部课程申请，按提交时间倒序返回。
    // Return all personal course applications for the current staff member or manager, newest first.
    List<CourseApplication> getMyApplications();
    // 按课程开始年份筛选自己的申请历史，保留所有状态的记录。
    // Return personal application history for the course start year, including every status.
    List<CourseApplication> getMyCourseHistory(int year);
    // 查询一条申请；只有申请人本人、直属经理或管理员可以查看。
    // Find one application; access is limited to its owner, their direct manager or an admin.
    CourseApplication getApplicationById(Long applicationId);
    // 查询指定员工在某个课程开始年份的全部申请历史，并检查查看权限。
    // Return an employee's application history for a course start year after checking viewing permission.
    List<CourseApplication> getEmployeeCourseHistory(Long employeeId, int year);
    // 查询当前经理直属员工的申请，并按员工 ID 分组；status 为 null 时包含全部状态。
    // Return direct reports' applications grouped by employee ID; a null status includes all statuses.
    Map<Long, List<CourseApplication>> getTeamApplications(ApplicationStatus status);
    // 供直属经理查看与目标申请日期重叠的其他已批准团队申请，不包含目标申请本身。
    // Let the direct manager view other approved team applications whose dates overlap the target application.
    List<CourseApplication> getApprovedTeamApplicationsOverlapping(Long applicationId);
    // 员工或经理提交申请；检查批次、日期、撞课和额度，在同一事务中预占资金与天数并保存为 APPLIED。
    // Submit a staff member's or manager's application; validate availability, dates, overlaps and allowance, then reserve money and days and save APPLIED in one transaction.
    // 交接内容选填，最长 1000 字符。
    // Work coverage is optional, with a maximum of 1000 characters.
    CourseApplication submitApplication(Long batchId, String justification, String dissemination);
    // 申请人修改开课前的待审批申请理由并转为 UPDATED；expectedVersion 必须与当前记录版本一致，不重复预占额度。
    // Let the owner edit a pending request before the course starts and mark it UPDATED; expectedVersion must match the stored version, and no further allowance is reserved.
    // 同时更新理由和交接内容；null 或空白交接内容表示清空。
    // Update justification and work coverage together; null or blank coverage clears it.
    CourseApplication updateApplication(Long applicationId, String justification, String dissemination, Integer expectedVersion);
    // 直属经理在开课前批准待审批申请，并记录意见；检查 expectedVersion、防止自审，额度已在提交时预占，不再次扣减。
    // Let the direct manager approve a pending request before the course starts and record a comment; check expectedVersion, forbid self-review and do not deduct the reserved allowance again.
    CourseApplication approveApplication(Long applicationId, String comment, Integer expectedVersion);
    // 直属经理填写原因拒绝待审批申请；校验 expectedVersion，并在同一事务中返还原资金和天数，失败时一起回滚。
    // Let the direct manager reject a pending request with a reason; check expectedVersion and restore its original money and days in the same transaction, rolling back together on failure.
    CourseApplication rejectApplication(Long applicationId, String reason, Integer expectedVersion);
    // 申请人在开课前撤回待审批申请；校验 expectedVersion，标记为 DELETED 并返还额度，保留数据库记录。
    // Let the owner withdraw a pending request before the course starts; check expectedVersion, mark it DELETED and restore allowance while retaining the database record.
    CourseApplication withdrawApplication(Long applicationId, Integer expectedVersion);
    // 申请人在开课前取消待审批或已批准的申请；校验 expectedVersion，转为 CANCELLED 并返还原额度，重复取消会失败。
    // Let the owner cancel a pending or approved request before the course starts; check expectedVersion, mark it CANCELLED and restore the original allowance, rejecting repeated cancellation.
    CourseApplication cancelApplication(Long applicationId, Integer expectedVersion);
    // 课程最后一天结束后，申请人填写培训心得并完成已批准的申请；校验 expectedVersion，不返还已使用额度。
    // After the final course date, let the owner complete an approved application with feedback; check expectedVersion and retain the consumed allowance.
    CourseApplication completeApplication(Long applicationId, String experience, Integer satisfactionRating, Integer expectedVersion);
}
