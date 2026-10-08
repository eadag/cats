package sg.edu.nus.iss.cats.service.impl;

import java.io.*;
import java.nio.file.*;
import java.util.UUID;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.*;
import sg.edu.nus.iss.cats.entity.Course;
import sg.edu.nus.iss.cats.repository.CourseRepository;
import sg.edu.nus.iss.cats.service.CourseImageService;
import sg.edu.nus.iss.cats.service.CourseService;
import sg.edu.nus.iss.cats.service.support.*;

@Service
@Transactional
public class CourseImageServiceImpl implements CourseImageService {
    private final CourseRepository courses;
    private final CourseService courseService;
    private final ServiceAccess access;
    private final Path root;

    // 封面使用独立目录，避免与报销凭证混用。
    // Keep covers in a separate directory from claim evidence.
    public CourseImageServiceImpl(CourseRepository courses, CourseService courseService, ServiceAccess access,
            @Value("${cats.storage.location:./storage}") String location) {
        this.courses = courses; this.courseService = courseService; this.access = access;
        this.root = Path.of(location).toAbsolutePath().normalize().resolve("course-images");
    }

    // 限制大小、格式和像素数，去除上传元数据；事务回滚删除新图，提交后才清理旧图。
    // Bound size, format and pixels, strip metadata, remove new files on rollback and old files only after commit.
    @Override
    public void replace(Long courseId, byte[] content) {
        access.admin();
        Course course = ServiceChecks.found(courses.findForUpdate(courseId), "Course");
        byte[] png = normalize(content);
        String old = course.getImageStorageKey();
        String key = UUID.randomUUID() + ".png";
        Path target = root.resolve(key);
        try { Files.createDirectories(root); Files.write(target, png, StandardOpenOption.CREATE_NEW); }
        catch (IOException error) { delete(key); throw new IllegalStateException("Unable to store course image", error); }
        course.setImageStorageKey(key);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            // 按事务结果清理文件，数据库失败时仍保留原图。
            // Clean up according to the transaction outcome, keeping the original on database failure.
            @Override public void afterCompletion(int status) { delete(status == STATUS_COMMITTED ? old : key); }
        });
    }

    // 移除关联成功提交后删除旧文件。
    // Delete the old file only after the removal commits.
    @Override
    public void remove(Long courseId) {
        access.admin();
        Course course = ServiceChecks.found(courses.findForUpdate(courseId), "Course");
        String old = course.getImageStorageKey();
        course.setImageStorageKey(null);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            // 已提交的数据不因文件清理失败而报告失败。
            // A cleanup failure must not misreport committed data as failed.
            @Override public void afterCommit() { delete(old); }
        });
    }

    // 只读取已授权课程关联的文件。
    // Read only the file associated with an authorized course.
    @Override @Transactional(readOnly = true)
    public byte[] read(Long courseId) {
        String key = courseService.getCourseById(courseId).getImageStorageKey();
        if (key == null) throw new jakarta.persistence.EntityNotFoundException("Course image not found");
        try {
            Path file = root.resolve(key).normalize();
            if (!file.getParent().equals(root) || Files.isSymbolicLink(file)) throw new IOException("Invalid image path");
            return Files.readAllBytes(file);
        } catch (IOException error) { throw new jakarta.persistence.EntityNotFoundException("Course image is unavailable"); }
    }

    // 实际解码 PNG/JPEG，拒绝伪装文件和超大尺寸；统一输出 PNG。
    // Decode actual PNG/JPEG data, reject disguised files and oversized dimensions, and output PNG.
    private byte[] normalize(byte[] bytes) {
        if (bytes == null || bytes.length == 0 || bytes.length > 5 * 1024 * 1024)
            throw new IllegalArgumentException("Choose a PNG or JPEG image up to 5 MB");
        try (ImageInputStream input = ImageIO.createImageInputStream(new ByteArrayInputStream(bytes))) {
            java.util.Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw new IllegalArgumentException("Choose a valid PNG or JPEG image");
            ImageReader reader = readers.next();
            try {
                String format = reader.getFormatName();
                if (!format.equalsIgnoreCase("png") && !format.equalsIgnoreCase("jpeg"))
                    throw new IllegalArgumentException("Only PNG and JPEG images are accepted");
                reader.setInput(input);
                if ((long) reader.getWidth(0) * reader.getHeight(0) > 16000000)
                    throw new IllegalArgumentException("Image must not exceed 16 megapixels");
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                ImageIO.write(reader.read(0), "png", out);
                return out.toByteArray();
            } finally { reader.dispose(); }
        } catch (IOException error) { throw new IllegalArgumentException("The image cannot be decoded", error); }
    }

    // 文件清理仅接受服务生成的标识，失败时记录供维护处理。
    // Cleanup accepts only generated keys and logs failures for maintenance.
    private void delete(String key) {
        if (key == null || !key.matches("[0-9a-f-]{36}\\.png")) return;
        try { Files.deleteIfExists(root.resolve(key)); }
        catch (IOException error) { System.getLogger(getClass().getName()).log(System.Logger.Level.WARNING, "Could not remove old course image", error); }
    }
}
