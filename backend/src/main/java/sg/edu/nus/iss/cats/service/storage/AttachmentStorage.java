package sg.edu.nus.iss.cats.service.storage;

import sg.edu.nus.iss.cats.service.model.AttachmentUpload;

public interface AttachmentStorage {
    // 定义保存附件并返回存储标识的契约；业务层用这个标识关联文件，无需知道底层存储位置。
    // Define storing an attachment and returning its storage key so business code can reference the file without knowing its physical location.
    String store(AttachmentUpload upload);
    // 定义根据存储标识读取文件二进制内容的契约；报销归属和权限由调用方提前检查。
    // Define reading file bytes by storage key; the caller must check claim ownership and access permission beforehand.
    byte[] read(String storageKey);
    // 只有数据库提交成功后才删除被替换的旧文件。
    // Delete replaced files only after the database transaction commits successfully.
    void deleteAfterCommit(String storageKey);
}
