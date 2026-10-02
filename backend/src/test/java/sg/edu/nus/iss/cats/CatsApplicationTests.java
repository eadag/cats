package sg.edu.nus.iss.cats;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;

// 使用独立内存库检查启动，避免测试依赖或修改开发者的 MySQL 数据。
@SpringBootTest
@ActiveProfiles("test")
class CatsApplicationTests {

	@Test
	void contextLoads() {
	}

}
