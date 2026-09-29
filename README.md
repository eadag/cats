# CATS

Angular 前端 + Spring Boot 后端 + MySQL 项目骨架。

## 目录

- `frontend/src/app/pages`：页面，按 Staff、Manager、Admin 分组。
- `frontend/src/app/components`：公共界面组件。
- `frontend/src/app/services`：HTTP API 调用和前端服务。
- `frontend/src/app/models`：前端数据类型。
- `frontend/src/app/guards`、`interceptors`、`validators`：路由控制、HTTP 拦截、表单校验。
- `backend/src/main/java/sg/edu/nus/iss/cats/controller`：REST 接口。
- `service`：业务流程、事务、额度和权限校验。
- `entity`：JPA 实体与状态行为。
- `repository`：数据库访问。
- `dto/request`、`dto/response`：接口输入与输出。
- `enums`、`security`、`storage`、`config`、`exception`：状态、认证授权、附件存储、配置和异常。
- `backend/src/main/resources/db/migration`：预留数据库迁移脚本位置；尚未接入迁移工具，不会自动执行。
- `docs`：需求、架构、ERD、类图、时序图、API 文档。

空文件夹中的 `.gitkeep` 用于版本控制保留目录，可在添加实际文件后删除。
当前只有项目骨架与欢迎页，尚未实现登录、申请、审批、报销或数据库表。

## 前端启动

使用 Node.js 24（本机已安装 24.21.0）。如果终端显示 Node 25，请先运行 `export PATH=/opt/homebrew/opt/node@24/bin:$PATH`，再使用 npm。

```sh
cd frontend
npm install
npm start
```

浏览器访问 http://localhost:4200。开发服务器将 `/api` 请求代理到 http://localhost:8080。
后端接口应统一使用 `/api` 前缀。生产部署需要另外配置代理和环境地址。

## 后端启动

要求 Java 21，以及可访问的 MySQL 数据库 `cats`。
先由数据库管理员创建数据库及具有所需权限的账号；本骨架不创建或修改现有数据库。

在另一个终端中：

```sh
cd backend
export DB_URL='jdbc:mysql://localhost:3306/cats'
export DB_USERNAME='cats_app'
read -s 'DB_PASSWORD?MySQL password: '
export DB_PASSWORD
./mvnw spring-boot:run
```

以上密码输入命令适用于 macOS 默认 zsh。也可以在运行配置中设置环境变量。
`.env.example` 仅列出变量，Spring Boot 不会自动加载 `.env`。
数据库只使用 MySQL。`ddl-auto=none`，不会自动创建或修改表。
附件目录默认是用户主目录下 `cats-storage`，可通过 `CATS_STORAGE_PATH` 修改，勿将上传文件放入前端公开目录。

## 构建与测试

```sh
cd frontend
npm run build
npm test -- --watch=false
```

```sh
cd backend
./mvnw -DskipTests package
```

后端生成的上下文测试需要先配置可访问的 MySQL，然后运行 `./mvnw test`。
在 VS Code 中打开整个 `cats` 文件夹即可同时管理前后端。
