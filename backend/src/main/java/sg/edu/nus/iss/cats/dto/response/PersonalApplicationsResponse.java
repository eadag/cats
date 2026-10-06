package sg.edu.nus.iss.cats.dto.response;

import java.util.List;
import sg.edu.nus.iss.cats.service.model.PersonalApplicationRecord;

// 返回只读值记录，不返回实体代理或其他员工数据。
// Return read-only value records, never entity proxies or another employee's data.
public record PersonalApplicationsResponse(List<PersonalApplicationRecord> records) {}
