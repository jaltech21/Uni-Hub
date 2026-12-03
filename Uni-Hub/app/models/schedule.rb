class Schedule < ApplicationRecord
  belongs_to :user
  belongs_to :instructor, class_name: "User", foreign_key: "instructor_id", optional: true
  belongs_to :department, optional: true

  has_many :schedule_participants, dependent: :destroy
  has_many :participants, through: :schedule_participants, source: :user
  has_many :students, -> { where(schedule_participants: { role: "student" }) }, through: :schedule_participants, source: :user

  has_many :enrollments, dependent: :destroy
  has_many :enrolled_students, through: :enrollments, source: :user
  has_many :active_enrollments, -> { where(status: "active") }, class_name: "Enrollment"
  has_many :active_students, through: :active_enrollments, source: :user

  has_many :assignments, dependent: :destroy
  has_many :schedule_reminders, dependent: :destroy

  before_validation :sync_course_fields

  # Validations
  validates :title, presence: true, length: { maximum: 255 }
  validates :course, presence: true
  validates :day_of_week, presence: true, inclusion: { in: 0..6 } # 0=Sunday, 6=Saturday
  validates :start_time, presence: true
  validates :end_time, presence: true
  validates :room, presence: true
  validates :class_date, presence: true, if: -> { course_id.present? }
  validate :end_time_after_start_time
  validate :class_date_not_in_past, if: -> { class_date.present? }
  validate :no_time_conflicts, on: :create

  # Scopes
  scope :for_day, ->(day) { where(day_of_week: day) }
  scope :for_course, ->(course_id) { where(course_id: course_id) }
  scope :upcoming, -> { where(class_date: Date.current..) }
  scope :for_instructor, ->(instructor_id) { where(instructor_id: instructor_id) }
  scope :by_department, ->(department) { where(department: department) if department.present? }
  scope :by_teacher, ->(teacher_id) { where(user_id: teacher_id) }
  scope :available_for_enrollment, -> { all }
  scope :recurring, -> { where(recurring: true) }
  scope :by_start_time, -> { order(:start_time) }
  scope :by_day_and_time, -> { order(:day_of_week, :start_time) }
  scope :active, -> { where("end_time >= ?", Time.current) }

  def self.ransackable_attributes(auth_object = nil)
    %w[id title description course course_id class_date day_of_week start_time end_time room instructor_id user_id recurring color created_at updated_at].freeze
  end

  def self.ransackable_associations(auth_object = nil)
    %w[user instructor schedule_participants participants students].freeze
  end

  # Instance methods
  def occurrence_on(date)
    target_date = class_date.presence || (recurring? ? next_occurrence_date(date) : nil)
    return nil if target_date.nil? || start_time.nil?

    Time.zone.local(
      target_date.year,
      target_date.month,
      target_date.day,
      start_time.hour,
      start_time.min
    )
  end

  def day_name
    return class_date.strftime("%A") if class_date.present?
    Date::DAYNAMES[day_of_week]
  end

  def formatted_time_range
    "#{start_time.strftime('%I:%M %p')} - #{end_time.strftime('%I:%M %p')}"
  end

  def duration_in_minutes
    ((end_time - start_time) / 60).to_i
  end

  def duration_in_hours
    (duration_in_minutes / 60.0).round(1)
  end

  def conflicts_with?(other_schedule)
    return false if day_of_week != other_schedule.day_of_week
    return false if instructor_id != other_schedule.instructor_id

    # Check if time ranges overlap
    (start_time < other_schedule.end_time) && (end_time > other_schedule.start_time)
  end

  def participant_count
    schedule_participants.active.count
  end

  def roster_students
    user_ids = enrollments.active.pluck(:user_id)
    user_ids += Enrollment.active.where(course_id: course_record.id).pluck(:user_id) if course_record.present?
    user_ids += schedule_participants.active.students.pluck(:user_id)

    User.where(id: user_ids.uniq)
  end

  def student_count
    roster_students.count
  end

  def duration_minutes
    return 0 unless start_time && end_time
    ((end_time - start_time) / 60).to_i
  end

  def add_participant(user, role: "student")
    schedule_participants.create(user: user, role: role)
  end

  def remove_participant(user)
    schedule_participants.find_by(user: user)&.destroy
  end

  def has_participant?(user)
    schedule_participants.exists?(user: user)
  end

  # Does this schedule's department accept the given student?
  # A schedule belongs to a department; students can only enroll when their
  # own department matches (or the schedule has no department restriction).
  def department_allows_student?(student)
    return true if department_id.nil?
    return true if student.can_access_department?(department)

    student.student? && student.can_access_department?(department)
  end

  # Enrollment capacity management
  def has_capacity?
    true  # No capacity limits for now
  end

  def available_slots
    Float::INFINITY  # Unlimited capacity for now
  end

  def course_assignments
    assignments.order(due_date: :desc)
  end

  def enrollment_percentage
    0  # No capacity tracking for now
  end

  # Display methods
  def full_name
    "#{course_code} - #{title}"
  end

  def course_code
    course
  end

  def course_name
    course_record&.full_name || course
  end

  def course_record
    Course.find_by(id: course_id)
  end

  def course_schedule_ids
    [ id ]
  end

  def time_display
    "#{day_name} #{formatted_time_range}"
  end

  def location
    room
  end

  def approved?
    approved_at.present? && cancelled_at.nil?
  end

  def cancelled?
    cancelled_at.present?
  end

  def past?
    return false if class_date.blank?
    return true if class_date < Date.current
    return false if class_date > Date.current

    occurrence = occurrence_on(class_date)
    occurrence.present? && occurrence <= Time.current
  end

  def reminders_enabled?
    !past? && !cancelled?
  end

  def status
    return "cancelled" if cancelled?
    return "approved" if approved?
    "pending"
  end

  private

  def next_occurrence_date(from_date)
    days_ahead = (day_of_week - from_date.wday) % 7
    from_date + days_ahead
  end

  def sync_course_fields
    self.course = course_record.full_code if course_id.present? && course_record.present?
    self.day_of_week = class_date.wday if class_date.present?
    self.department_id ||= course_record.department_id if course_record.present?
  end

  def end_time_after_start_time
    return if end_time.blank? || start_time.blank?

    if end_time <= start_time
      errors.add(:end_time, "must be after start time")
    end
  end

  def no_time_conflicts
    return unless instructor_id.present? && start_time.present? && end_time.present?
    return if class_date.blank? && day_of_week.blank?

    conflicting = Schedule.where(instructor_id: instructor_id).where.not(id: id)
    conflicting = if class_date.present?
                    conflicting.where(class_date: class_date)
    else
                    conflicting.where(day_of_week: day_of_week, class_date: nil)
    end
    conflicting = conflicting.where("start_time < ? AND end_time > ?", end_time, start_time)

    if conflicting.exists?
      errors.add(:base, "Schedule conflicts with another class for this instructor on #{day_name}")
    end
  end

  def class_date_not_in_past
    return if class_date.blank? || class_date >= Date.current

    errors.add(:class_date, "must be today or in the future")
  end
end
