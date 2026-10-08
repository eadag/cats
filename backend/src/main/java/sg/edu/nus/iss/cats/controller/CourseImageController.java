package sg.edu.nus.iss.cats.controller;

import java.io.IOException;
import jakarta.validation.constraints.Positive;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import sg.edu.nus.iss.cats.service.CourseImageService;

@RestController
@RequestMapping("/api/courses/{courseId}/image")
public class CourseImageController {
    private final CourseImageService images;
    // 注入封面服务，权限和存储在 Service 中处理。
    // Inject cover operations; permissions and storage belong to the service.
    public CourseImageController(CourseImageService images) { this.images = images; }

    // 接收管理员上传的封面，不信任文件名或声明的 MIME 类型。
    // Accept an Admin cover upload without trusting the filename or declared MIME type.
    @PutMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Void> replace(@PathVariable @Positive Long courseId, @RequestPart("image") MultipartFile image) throws IOException {
        if (image.getSize() > 5 * 1024 * 1024) throw new IllegalArgumentException("Image must not exceed 5 MB");
        images.replace(courseId, image.getBytes());
        return ResponseEntity.noContent().build();
    }
    // 读取统一 PNG，登录与课程可见性由 Service 验证。
    // Read normalized PNG after service-level session and visibility checks.
    @GetMapping
    public ResponseEntity<byte[]> read(@PathVariable @Positive Long courseId) {
        return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG).cacheControl(CacheControl.noStore())
            .header("X-Content-Type-Options", "nosniff").body(images.read(courseId));
    }
    // 移除封面后前端使用默认主题图片。
    // Let the frontend restore a topic cover after removing the custom image.
    @DeleteMapping
    public ResponseEntity<Void> remove(@PathVariable @Positive Long courseId) {
        images.remove(courseId); return ResponseEntity.noContent().build();
    }
}
