/**
 * Type definitions for UniHub Mobile App
 */

export interface User {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  username?: string;
  role:
    | "student"
    | "teacher"
    | "tutor"
    | "admin"
    | "super_admin"
    | "compliance_manager"
    | "compliance_assessor"
    | "department_head";
  // Null for Google-created accounts, which arrive with no department until the
  // person completes their academic profile.
  department_id: number | null;
  department_name?: string | null;
  level?: string | null;
  level_label?: string | null;
  program_of_study?: string | null;
  program_of_study_label?: string | null;
  // Google sign-ins land without a department or academic fields, so the app
  // has to push them through onboarding before anything else.
  needs_academic_profile?: boolean;
  profile_picture_url?: string;
  created_at: string;
  updated_at: string;
}

export function userIsAdmin(user: User | null): boolean {
  return Boolean(user && (user.role === "admin" || user.role === "super_admin"));
}

export function userIsTeacher(user: User | null): boolean {
  return Boolean(user && (user.role === "teacher" || user.role === "tutor"));
}

export function userIsStudent(user: User | null): boolean {
  return Boolean(user && user.role === "student");
}

export interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  error: string | null;
}

// Roles a visitor may pick for themselves. Anything else (admin,
// department_head, compliance_*) is granted by an administrator and the
// server falls back to student for unknown values.
export type RegistrationRole = "student" | "teacher";

export interface RegistrationChoice {
  value: string;
  label: string;
}

export interface RegistrationDepartment {
  id: number;
  name: string;
  code?: string | null;
  // True for the "Other" sentinel, which is never a real department: the
  // registrant types a name and the server creates the department.
  other: boolean;
}

export interface RegistrationOptions {
  departments: RegistrationDepartment[];
  levels: RegistrationChoice[];
  programs_of_study: RegistrationChoice[];
  diploma_levels: string[];
}

export interface RegisterPayload {
  first_name: string;
  last_name: string;
  email: string;
  password: string;
  password_confirmation: string;
  username?: string;
  role: RegistrationRole;
  // Academic fields are only sent for students; the server clears them for
  // every other role.
  department_id?: number;
  level?: string;
  program_of_study?: string;
  other_department?: string;
}

export interface NoteFile {
  filename: string;
  content_type?: string | null;
  byte_size?: number | null;
  url: string;
}

export interface Note {
  id: number;
  title: string;
  content: string;
  module_name?: string | null;
  course_id?: number | null;
  course_name?: string | null;
  course_full_code?: string | null;
  uploader_id?: number;
  uploader_name?: string | null;
  file?: NoteFile | null;
  tags?: { id: number; name: string }[];
  created_at: string;
  updated_at: string;
}

export interface Assignment {
  id: number;
  title: string;
  description: string;
  due_date: string;
  points?: number;
  category?: string;
  grading_criteria?: string;
  allow_resubmission?: boolean;
  teacher_id: number;
  course_id?: number;
  course_name?: string;
  status?: "pending" | "submitted" | "graded";
  created_at: string;
  updated_at: string;
}

export interface AssignmentCreatePayload {
  title: string;
  description: string;
  due_date: string;
  points: number;
  category: string;
  grading_criteria?: string;
  allow_resubmission?: boolean;
  course_name?: string;
  schedule_id?: number;
}

export interface Submission {
  id: number;
  student_id: number;
  student_name?: string;
  assignment_id: number;
  content?: string;
  file_url?: string;
  grade?: number | null;
  feedback?: string | null;
  status?: string;
  submitted_at: string;
  graded_at?: string | null;
}

export interface Schedule {
  id: number;
  title: string;
  start_time: string;
  end_time: string;
  day_of_week: string | number;
  day_name?: string;
  class_date?: string;
  student_id: number;
  course_id?: number;
  course_name?: string;
  location?: string;
  instructor_name?: string;
  status?: "pending" | "approved" | "cancelled";
  description?: string;
  recurring?: boolean;
  reminder?: ScheduleReminder | null;
  reminders_enabled?: boolean;
}

export interface ScheduleReminder {
  id: number;
  schedule_id: number;
  minutes_before: number;
  label?: string;
}

export interface ScheduleCreatePayload {
  title?: string;
  course_id: number;
  class_date: string;
  start_time: string;
  end_time: string;
  room: string;
  description?: string;
}

export interface Enrollment {
  id: number;
  student_id: number;
  student_name?: string | null;
  course_id?: number | null;
  course_name?: string | null;
  course_full_code?: string | null;
  schedule_id?: number | null;
  schedule_title?: string | null;
  status?: "pending" | "active" | "declined" | string;
  decline_reason?: string | null;
  decided_by_id?: number | null;
  decided_by_name?: string | null;
  decided_at?: string | null;
  academic_year?: string | null;
  semester?: string | null;
  created_at: string;
}

export interface Message {
  id: number;
  sender_id: number;
  recipient_id: number;
  content: string;
  read: boolean;
  sender_name?: string;
  recipient_name?: string;
  created_at: string;
}

export interface Conversation {
  id: number;
  user: {
    id: number;
    name: string;
  };
  last_message: string | null;
  last_message_at: string | null;
  unread_count: number;
}

export interface Notification {
  id: number;
  title: string;
  body: string;
  read: boolean;
  notification_type?: string;
  action_url?: string | null;
  created_at: string;
}

export interface Announcement {
  id: number;
  title: string;
  content: string;
  priority: "low" | "normal" | "high" | "urgent";
  pinned: boolean;
  department_id: number;
  department_name?: string;
  author_name?: string;
  published_at?: string | null;
  expires_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendanceList {
  id: number;
  teacher_id: number;
  title: string;
  description?: string | null;
  list_date: string;
  attendance_code?: string | null;
  code_expires_in?: number | null;
  schedule_id?: number | null;
}

export interface AttendanceCode {
  attendance_list_id: number;
  code: string;
  qr_code: string;
  expires_in: number;
  server_time?: string;
}

export interface AttendanceRecord {
  id: number;
  attendance_list_id: number;
  list_title?: string;
  list_date?: string;
  student_id: number;
  student_name?: string;
  status: "present" | "absent" | "late";
  present?: boolean;
  created_at: string;
}

export interface Folder {
  id: number;
  name: string;
  parent_id?: number | null;
  created_at: string;
}

export interface Department {
  id: number;
  name: string;
  code?: string;
  active?: boolean;
  created_at: string;
}

export interface Course {
  id: number;
  name: string;
  code: string;
  department_id: number;
  active?: boolean;
  created_at: string;
}

export interface AdminUser extends User {
  department_name?: string;
  active: boolean;
}

export interface HomeStats {
  classes_today: number;
  assignments_due: number;
  notes_count: number;
  today_schedule: Schedule[];
  upcoming_tasks: Assignment[];
}

export interface Quiz {
  id: number;
  title: string;
  description: string;
  created_by: number;
  created_at: string;
  updated_at: string;
}

export interface QuizQuestion {
  id: number;
  quiz_id: number;
  question_text: string;
  question_type: "multiple_choice" | "fill_in" | "short_answer";
  options?: string[];
  correct_answer?: string;
}

export interface Summarization {
  id: number;
  original_text: string;
  summary_text: string;
  student_id: number;
  created_at: string;
}

export interface GoogleAuthorization {
  authorization_url: string;
  redirect_uri: string;
  available: boolean;
}

export interface ApiError {
  status: number;
  message: string;
  // Machine-readable reason from the API error envelope (for example
  // OAUTH_UNAVAILABLE, OAUTH_FAILED or ACCOUNT_INACTIVE).
  code?: string;
  errors?: Record<string, string[]>;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: ApiError;
  message?: string;
}

export interface CourseSummary {
  id: number;
  name: string;
  code?: string;
  full_code?: string;
  department_id?: number;
  department_name?: string | null;
  credits?: number | null;
  level?: string | null;
  delivery_method?: string | null;
  max_students?: number | null;
  approved_tutors?: { id: number; name: string }[];
}

// A tutor's own course-selection record from /course_selections. The backend
// serializes the running slot counters on every row so the client can render
// capacity without a dedicated endpoint.
export interface CourseSelection {
  id: number;
  course_id: number;
  course_full_code?: string | null;
  course_name?: string | null;
  department_name?: string | null;
  status: "pending" | "approved" | "declined" | string;
  decline_reason?: string | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  requested_at?: string | null;
  max_courses: number;
  used_slots: number;
}

// An enrollment as seen by a tutor/admin in /tutor_courses (#show | #students).
export interface RosterEnrollment {
  id: number;
  student_id: number;
  student_name?: string | null;
  student_email?: string | null;
  student_department?: string | null;
  status?: string;
  decline_reason?: string | null;
  decided_by_name?: string | null;
  decided_at?: string | null;
  created_at: string;
}

// /tutor_courses index row — note `id` is the course id (no course_id key).
export interface TutorCourse {
  id: number;
  name: string;
  code?: string;
  full_code?: string;
  department_name?: string | null;
  credits?: number | null;
  level?: string | null;
  delivery_method?: string | null;
  pending_count: number;
  active_count: number;
  declined_count: number;
}

export interface TutorCourseDetail {
  course: TutorCourse & {
    description?: string | null;
    approved_tutors?: { id: number; name: string }[];
  };
  pending: RosterEnrollment[];
  active: RosterEnrollment[];
  declined: RosterEnrollment[];
}

// /admin/course_approvals row (tutor_course_assignment serialization).
export interface CourseApprovalItem {
  id: number;
  tutor_id?: number;
  tutor_name?: string | null;
  tutor_email?: string | null;
  course_id?: number;
  course_full_code?: string | null;
  course_name?: string | null;
  department_name?: string | null;
  status?: "pending" | "approved" | "declined" | string;
  decline_reason?: string | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  requested_at?: string | null;
}
