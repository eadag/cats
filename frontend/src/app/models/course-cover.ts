import type { CourseResponse } from './course.model';

// 本地主题照片来自 Pexels；自定义封面始终优先，缺失时按主题选择示意照片。
// Locally bundled Pexels topic photos are illustrative fallbacks; custom covers always take precedence.
// https://www.pexels.com/photo/woman-programming-on-a-notebook-1181359/
// https://www.pexels.com/photo/a-group-of-people-having-a-meeting-in-the-office-7710140/
// https://www.pexels.com/photo/graph-on-laptop-screen-3861957/
export function defaultCourseCover(course: CourseResponse): string {
  const name = course.courseName.toLowerCase();
  if (/data|analy|\bexcel\b|finance|power bi/.test(name)) return '/images/courses/analytics.jpg';
  if (/java|python|cloud|software|security|code|sql|web|digital/.test(name)) return '/images/courses/technology.jpg';
  return '/images/courses/teamwork.jpg';
}

// 自定义封面接口沿用同源会话，不使用外站图片跟踪员工访问。
// Custom covers use same-origin sessions rather than remote image tracking.
export function courseCover(course: CourseResponse): string { return course.imageUrl || defaultCourseCover(course); }
