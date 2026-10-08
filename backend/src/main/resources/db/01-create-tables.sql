-- CATS 初始建表脚本（MySQL）
-- 根据 2026-10-04 当前 Entity 映射，由 Hibernate MySQLDialect 导出。
-- 在已存在且没有表的 cats 数据库中，用具备建表权限的账号执行一次。
-- 共 14 张表（含 employee_role 中间表）、16 个外键。
-- 先建表，再添加唯一约束和外键，以避免创建顺序的依赖问题。
-- 此脚本不删除表，也不插入业务数据。若中途失败，请先检查错误及已建表状态。
-- 时间戳、状态等默认值由实体构造器/生命周期方法赋值；直接 SQL 插入须自行提供。
-- Java 枚举按当前 Hibernate 映射导出为 MySQL ENUM；值与 Java 枚举名称一致。

USE cats;

-- 只存附件元数据；文件本体通过 storage_key 定位。
create table claim_attachment (
    attachment_id bigint not null auto_increment,
    claim_id bigint not null,
    uploaded_at datetime(6) not null,
    mime_type varchar(100) not null,
    file_name varchar(255) not null,
    storage_key varchar(255) not null,
    attachment_type enum ('COMPLETION_CERTIFICATE','RECEIPT') not null,
    primary key (attachment_id)
) engine=InnoDB default charset=utf8mb4;

create table course (
    duration decimal(10,2) not null,
    course_fee decimal(10,2) not null,
    is_active bit not null,
    category_id bigint not null,
    course_id bigint not null auto_increment,
    create_time datetime(6) not null,
    domain_id bigint not null,
    provider_id bigint not null,
    update_time datetime(6) not null,
    course_name varchar(255) not null,
    description varchar(2000),
    difficulty varchar(20),
    standard_training_days decimal(5,1),
    image_storage_key varchar(100),
    primary key (course_id)
) engine=InnoDB default charset=utf8mb4;

-- employee_id 指向培训余额记录；version 用于乐观锁。
create table course_application (
    version integer not null,
    application_id bigint not null auto_increment,
    batch_id bigint not null,
    complete_at datetime(6),
    employee_id bigint not null,
    reviewed_at datetime(6),
    reviewed_by bigint,
    submitted_at datetime(6) not null,
    updated_at datetime(6) not null,
    earned_lightning INT NOT NULL DEFAULT 0 CHECK (earned_lightning BETWEEN 0 AND 5),
    satisfaction_rating INT NULL CHECK (satisfaction_rating BETWEEN 1 AND 5),
    experience_comments varchar(255),
    justification varchar(255) not null,
    dissemination varchar(1000),
    review_comment varchar(255),
    application_status enum ('APPLIED','APPROVED','CANCELLED','COMPLETED','DELETED','REJECTED','UPDATED') not null,
    primary key (application_id)
) engine=InnoDB default charset=utf8mb4;

create table course_batch (
    batch_size integer not null default 20,
    start_date date not null,
    start_time time(0) not null,
    batch_id bigint not null auto_increment,
    course_id bigint not null,
    create_time datetime(6) not null,
    update_time datetime(6) not null,
    batch_status enum ('CANCELLED','CLOSED','OPEN') not null,
    primary key (batch_id)
) engine=InnoDB default charset=utf8mb4;

create table course_category (
    category_id bigint not null auto_increment,
    category_code varchar(255) not null,
    category_name enum ('EXTERNAL','INTERNAL','PROFESSIONALCERTIFICATION') not null,
    primary key (category_id)
) engine=InnoDB default charset=utf8mb4;

create table course_domain (
    is_active bit not null,
    domain_id bigint not null auto_increment,
    domain_code varchar(255) not null,
    domain_name enum ('LEADERSHIP','MANAGEMENT','SCIENCE','SKILL','TECHNOLOGY') not null,
    primary key (domain_id)
) engine=InnoDB default charset=utf8mb4;

-- 保留撤回历史，业务服务在父申请写锁下限制非撤回报销只能有一条。
-- Retain withdrawn history; the service uses the parent lock to allow only one non-withdrawn claim.
create table course_fee_claim (
    claim_amount decimal(10,2) not null,
    application_id bigint not null,
    claim_id bigint not null auto_increment,
    reimbursed_at datetime(6),
    reviewed_at datetime(6),
    reviewed_by bigint,
    submitted_at datetime(6) not null,
    update_at datetime(6) not null,
    review_comment varchar(255),
    status enum ('APPROVED','REIMBURSED','REJECTED','SUBMITTED','WITHDRAWN') not null,
    version integer not null default 0,
    primary key (claim_id)
) engine=InnoDB default charset=utf8mb4;

-- 职位分类及年度培训额度标准。
create table designation (
    annual_entitled_budget decimal(10,2) not null,
    annual_entitled_days decimal(10,2) not null,
    designation_id bigint not null auto_increment,
    designation_name varchar(255) not null,
    primary key (designation_id)
) engine=InnoDB default charset=utf8mb4;

-- 员工账号、岗位及汇报关系。最高负责人 reporting_manager_id 可以为空。
create table employee (
    is_active bit not null default 1,
    create_time datetime(6) not null,
    designation_id bigint not null,
    employee_id bigint not null auto_increment,
    reporting_manager_id bigint,
    update_time datetime(6) not null,
    email varchar(255) not null,
    full_name varchar(255) not null,
    job_title varchar(255) not null,
    password_hashcode varchar(255) not null,
    username varchar(255) not null,
    primary key (employee_id)
) engine=InnoDB default charset=utf8mb4;

-- 员工与角色的中间表；使用联合主键避免重复分配。
create table employee_role (
    employee_id bigint not null,
    role_id varchar(255) not null,
    primary key (employee_id, role_id)
) engine=InnoDB default charset=utf8mb4;

-- 当前培训余额；employee_id 同时是主键和指向 employee 的外键。
create table employee_training_balance (
    remaining_balance decimal(10,2) not null,
    remaining_days decimal(10,2) not null,
    budget_designation_id bigint not null,
    create_date datetime(6) not null,
    employee_id bigint not null,
    update_date datetime(6) not null,
    primary key (employee_id)
) engine=InnoDB default charset=utf8mb4;

create table public_holiday (
    holiday_duration integer not null,
    holiday_start_date date not null,
    holiday_id bigint not null auto_increment,
    holiday_name varchar(255) not null,
    primary key (holiday_id)
) engine=InnoDB default charset=utf8mb4;

-- role_id 是 Java String 对应的 VARCHAR，不是自增编号；role_code 已移除。
create table role (
    role_id varchar(255) not null,
    role_name varchar(255) not null,
    primary key (role_id)
) engine=InnoDB default charset=utf8mb4;

create table training_provider (
    is_active bit not null,
    provider_id bigint not null auto_increment,
    contact_email varchar(255) not null,
    contact_phone varchar(255) not null,
    provider_name varchar(255) not null,
    website varchar(255) not null,
    primary key (provider_id)
) engine=InnoDB default charset=utf8mb4;

alter table claim_attachment 
   add constraint UK6ng9grhdh5s0jj9nx1hl5phky unique (storage_key);

alter table course_category 
   add constraint UKnnlw69x3em9sedgp3uho2gf6t unique (category_code);

alter table course_category 
   add constraint UK6uiqf7wfwcf9ptrsdv8chxj32 unique (category_name);

alter table course_domain 
   add constraint UKok2qtsvmd6bijwip940eryrh1 unique (domain_code);

alter table course_domain 
   add constraint UK5bkw0fqjd7wn3uqtrntm6k349 unique (domain_name);

create index idx_claim_application on course_fee_claim (application_id);

alter table designation 
   add constraint UKab40di1ei0421webla3ahr5mc unique (designation_name);

alter table employee 
   add constraint UKim8flsuftl52etbhgnr62d6wh unique (username);

alter table claim_attachment 
   add constraint FKdwbspfwh1fo7kb0y289qpwygd 
   foreign key (claim_id) 
   references course_fee_claim (claim_id);

alter table course 
   add constraint FKbnefdeo2rp4e3aflyp2rsw1nb 
   foreign key (category_id) 
   references course_category (category_id);

alter table course 
   add constraint FKd7653d9m04dgjj5o7730su749 
   foreign key (domain_id) 
   references course_domain (domain_id);

alter table course 
   add constraint FKqne1eowxlhrk457ewi7vggfau 
   foreign key (provider_id) 
   references training_provider (provider_id);

alter table course_application 
   add constraint FKb3901fp76k11vxx68xy3r8f4n 
   foreign key (batch_id) 
   references course_batch (batch_id);

alter table course_application 
   add constraint FK5opnhdnx12xh960nc3pjw0cn6 
   foreign key (reviewed_by) 
   references employee (employee_id);

alter table course_application 
   add constraint FKp6092a0bvu4an17vjebmvf9p8 
   foreign key (employee_id) 
   references employee_training_balance (employee_id);

alter table course_batch 
   add constraint FKat1eryd198xq5bd11c3ev49po 
   foreign key (course_id) 
   references course (course_id);

alter table course_fee_claim 
   add constraint FKbv4exagc2pqdwew0rq161ymv0 
   foreign key (application_id) 
   references course_application (application_id);

alter table course_fee_claim 
   add constraint FK7v5ynhk6pkeh3xygqijiadjf5 
   foreign key (reviewed_by) 
   references employee (employee_id);

alter table employee 
   add constraint FK5vd2yco7en4nguyi0jgudgjey 
   foreign key (designation_id) 
   references designation (designation_id);

alter table employee 
   add constraint FKn4ry427p0qpnybw914pylhhco 
   foreign key (reporting_manager_id) 
   references employee (employee_id);

alter table employee_role 
   add constraint FK7jol9jrbtlt6ctiehegh6besp 
   foreign key (role_id) 
   references role (role_id);

alter table employee_role 
   add constraint FKo7rvk7ejtx29vru9cyhf7o68a 
   foreign key (employee_id) 
   references employee (employee_id);

alter table employee_training_balance 
   add constraint FK8i24iqbcvpteev2ek969wrw6 
   foreign key (budget_designation_id) 
   references designation (designation_id);

alter table employee_training_balance 
   add constraint FKlf53nteh9gkw4if22fu0qgn72 
   foreign key (employee_id) 
   references employee (employee_id);

-- 验证结果应包含 14 张表。
SHOW TABLES;
