package sg.edu.nus.iss.cats.service;

import sg.edu.nus.iss.cats.service.model.TeamTraining;

public interface TeamTrainingService {
    // 查询直属员工的当前余额和本年实际支付报销金额，保留没有培训记录的成员。
    // Read direct reports' current balances and this year's paid reimbursements, including members without training.
    TeamTraining getTeam();

    // 重新检查直属关系后读取指定员工的已批准和已完成培训及反馈。
    // Recheck the reporting relationship before reading the employee's approved/completed training and feedback.
    TeamTraining.Detail getEmployeeTraining(Long employeeId);
}
