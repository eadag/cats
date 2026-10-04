package sg.edu.nus.iss.cats.service.model;

import sg.edu.nus.iss.cats.enums.AttachmentType;

// 上传附件时传递的数据容器，不是 JPA 实体，不生成数据库表。
// Carry attachment upload data; this record is not a JPA entity and creates no database table.
// Java 自动生成构造器支持、type()、fileName()、mimeType() 及 equals/hashCode/toString；content() 在下方显式返回数组副本。
// Java supplies record construction support, type(), fileName(), mimeType() and equals/hashCode/toString; the explicit content() below returns an array copy.
// type: 附件业务类型 / Business attachment type.
// fileName: 原始文件名 / Original file name.
// mimeType: 文件媒体类型 / File MIME type.
// content: 文件内容字节 / File content bytes.
public record AttachmentUpload(AttachmentType type, String fileName, String mimeType, byte[] content) {
    // 创建上传数据对象时检查文件内容非空，并复制字节数组，防止外部修改传入数组后影响本对象。
    // Require file content and copy its byte array during construction so changes to the supplied array cannot alter this upload object.
    public AttachmentUpload {
        if (content == null) throw new IllegalArgumentException("File content is required");
        content = content.clone();
    }
    // 返回文件内容数组的副本，避免调用方通过修改返回数组改变上传对象内部的数据。
    // Return a copy of the file-content array so callers cannot change the upload object's internal data through the returned array.
    @Override
    public byte[] content() { return content.clone(); }
}
