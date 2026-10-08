package sg.edu.nus.iss.cats.service;

public interface CourseImageService {
    // 管理员替换封面，解码验证后保存为 PNG。
    // Replace a cover as Admin after decoding and normalizing it to PNG.
    void replace(Long courseId, byte[] content);
    // 管理员移除封面，保留课程与申请数据。
    // Remove the cover as Admin without deleting course or application data.
    void remove(Long courseId);
    // 按课程权限读取封面，不允许访问任意存储路径。
    // Read a cover using course permissions, never arbitrary storage paths.
    byte[] read(Long courseId);
}
