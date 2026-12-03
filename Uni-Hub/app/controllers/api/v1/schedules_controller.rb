module Api
  module V1
    class SchedulesController < BaseController
      before_action :set_schedule, only: [ :show, :enroll, :unenroll ]

      def index
        schedules = schedule_scope.includes(:instructor, :schedule_participants, :schedule_reminders)
        schedules = schedules.where(course_id: params[:course_id]) if params[:course_id].present?
        schedules = schedules.order(:class_date, :start_time)
        render_success(schedules.map { |s| serialize_schedule(s) })
      end

      def create
        return render_forbidden unless current_user.teacher?

        course = Course.find_by(id: schedule_params[:course_id])
        return render_error("Course not found", status: :not_found, code: "NOT_FOUND") if course.nil?
        return render_forbidden unless course.approved_tutor?(current_user)

        schedule = Schedule.new(
          user: current_user,
          instructor: current_user,
          course_id: course.id,
          department: course.department,
          title: schedule_params[:title].presence || "Class session",
          class_date: parse_date(schedule_params[:class_date]),
          start_time: parse_time(schedule_params[:start_time]),
          end_time: parse_time(schedule_params[:end_time]),
          room: schedule_params[:room].presence || schedule_params[:place].presence,
          description: schedule_params[:description],
          color: schedule_params[:color].presence || "#3b5bfd",
          recurring: false
        )

        if schedule.save
          NotificationService.notify_schedule_created(schedule)
          render_success(serialize_schedule(schedule), status: :created)
        else
          render_error(
            "Validation failed",
            status: :unprocessable_entity,
            code: "VALIDATION_ERROR",
            errors: schedule.errors.messages
          )
        end
      end

      def browse
        return render_forbidden unless current_user.student?

        course_ids = enrolled_course_ids
        schedules = Schedule.where(course_id: course_ids)
                            .or(Schedule.where(course_id: nil, course: legacy_course_codes(course_ids)))
                            .includes(:instructor, :department, :schedule_reminders)
                            .order(:class_date, :start_time)
        render_success(schedules.map { |s| serialize_schedule(s) })
      end

      def show
        render_success(serialize_schedule(@schedule, participantCount: true))
      end

      def enroll
        return render_forbidden unless current_user.student?
        return render_forbidden if current_user.department_id.nil?
        return render_error("You are already enrolled in this class", status: :unprocessable_entity, code: "ALREADY_ENROLLED") if @schedule.has_participant?(current_user)
        return render_error("Your department is not eligible for this course", status: :forbidden, code: "DEPARTMENT_MISMATCH") unless @schedule.department_allows_student?(current_user)

        participant = ScheduleParticipant.create(schedule: @schedule, user: current_user, role: "student")
        if participant.persisted?
          Enrollment.find_or_create_by(user: current_user, schedule: @schedule, status: "active")
          render_success(serialize_schedule(@schedule), status: :created)
        else
          render_error(
            "Failed to enroll in the class",
            status: :unprocessable_entity,
            code: "VALIDATION_ERROR",
            errors: participant.errors.messages
          )
        end
      end

      def unenroll
        return render_forbidden unless current_user.student?

        @schedule.remove_participant(current_user)
        current_user.enrollments.find_by(schedule: @schedule)&.destroy
        render_message("Successfully unenrolled from the class.")
      end

      private

      def parse_date(value)
        return nil if value.blank?
        Date.iso8601(value.to_s)
      rescue ArgumentError
        nil
      end

      def parse_time(value)
        return nil if value.blank?
        Time.zone.parse(value.to_s)
      rescue ArgumentError
        nil
      end

      def schedule_params
        if params[:schedule].present?
          params.expect(schedule: [ :title, :course_id, :class_date, :date, :start_time, :end_time, :room, :place, :description, :color ])
        else
          params.permit(:title, :course_id, :class_date, :date, :start_time, :end_time, :room, :place, :description, :color)
        end
      end

      def set_schedule
        @schedule = Schedule.find(params[:id])
      end

      def schedule_scope
        if current_user.teacher?
          approved = current_user.approved_courses
          Schedule.where(instructor_id: current_user.id)
                  .or(Schedule.where(course_id: approved.select(:id)))
                  .or(Schedule.where(course_id: nil, course: approved.map(&:full_code)))
                  .distinct
        elsif current_user.admin? || current_user.super_admin?
          Schedule.all
        else
          course_ids = enrolled_course_ids
          schedule_ids = current_user.enrolled_schedules.pluck(:id)
          Schedule.where(course_id: course_ids)
                  .or(Schedule.where(course_id: nil, course: legacy_course_codes(course_ids)))
                  .or(Schedule.where(id: schedule_ids))
                  .distinct
        end
      end

      def enrolled_course_ids
        current_user.active_enrollments.where.not(course_id: nil).pluck(:course_id)
      end

      def legacy_course_codes(course_ids)
        Course.where(id: course_ids).map(&:full_code)
      end

      def reminder_payload(schedule)
        reminder = if schedule.association(:schedule_reminders).loaded?
                     schedule.schedule_reminders.detect { |item| item.user_id == current_user.id }
        else
                     current_user.schedule_reminders.find_by(schedule: schedule)
        end
        return nil if reminder.nil?

        {
          id: reminder.id,
          schedule_id: reminder.schedule_id,
          minutes_before: reminder.minutes_before,
          label: reminder.time_label
        }
      end

      def serialize_schedule(schedule, participantCount: false)
        {
          id: schedule.id,
          title: schedule.title,
          start_time: schedule.start_time,
          end_time: schedule.end_time,
          day_of_week: schedule.day_of_week,
          day_name: schedule.day_name,
          class_date: schedule.class_date,
          student_id: current_user.id,
          course_id: schedule.course_id,
          course_name: schedule.course_name,
          description: schedule.description,
          location: schedule.room,
          instructor_name: schedule.instructor&.full_name,
          status: schedule.status,
          reminders_enabled: schedule.reminders_enabled?,
          created_at: schedule.created_at,
          updated_at: schedule.updated_at
        }.tap do |payload|
          payload[:reminder] = reminder_payload(schedule)
          if participantCount
            payload[:participants_count] = schedule.schedule_participants.active.count
            payload[:enrolled] = schedule.has_participant?(current_user)
          end
        end
      end
    end
  end
end
