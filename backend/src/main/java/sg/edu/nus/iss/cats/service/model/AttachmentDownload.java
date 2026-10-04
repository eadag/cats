package sg.edu.nus.iss.cats.service.model;

// 下载结果的数据容器，保存文件名、媒体类型和内容；Web 层应以附件下载方式发送。
// Carry the download name, MIME type and content; the web layer should send it as an attachment download.
// Java 自动生成构造器、fileName()、mimeType()、content() 以及 equals/hashCode/toString，无需另写 getter。
// Java generates the constructor, fileName(), mimeType(), content() and equals/hashCode/toString, so separate getters are unnecessary.
// fileName: 下载文件名 / Download file name.
// mimeType: 文件媒体类型 / File MIME type.
// content: 返回给调用方的字节数组 / File bytes returned to the caller.
public record AttachmentDownload(String fileName, String mimeType, byte[] content) {}
