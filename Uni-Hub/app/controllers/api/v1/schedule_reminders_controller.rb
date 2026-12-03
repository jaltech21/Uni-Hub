module Api
  module V1
    class ScheduleRemindersController < BaseController
      before_action :ensure_student!, :set_schedule

      def show
        reminder = current_user.schedule_reminders.find_by(schedule: @schedule)
        render_success(reminder ? serialize_reminder(reminder) : nil)
      end

      def create
        if @schedule.past?
          return render_error("This class has already passed", status: :unprocessable_entity, code: "SCHEDULE_PASSED")
        end
        unless @schedule.reminders_enabled?
          return render_error("This class was cancelled", status: :unprocessable_entity, code: "SCHEDULE_CANCELLED")
        end

        reminder = current_user.schedule_reminders.find_or_initialize_by(schedule: @schedule)
        was_new = reminder.new_record?
        reminder.minutes_before = reminder_params[:minutes_before].presence&.to_i || ScheduleReminder::DEFAULT_MINUTES_BEFORE
        reminder.save!

        render_success(serialize_reminder(reminder), status: was_new ? :created : :ok)
      end

      def destroy
        reminder = current_user.schedule_reminders.find_by(schedule: @schedule)
        return render_error("Reminder not found", status: :not_found, code: "NOT_FOUND") if reminder.nil?

        reminder.destroy!
        render_message("Reminder removed.")
      end

      private

      def ensure_student!
        render_forbidden unless current_user.student?
      end

      def set_schedule
        @schedule = schedule_scope.find(params[:schedule_id])
      end

      def schedule_scope
        course_ids = enrolled_course_ids
        schedule_ids = current_user.enrolled_schedules.pluck(:id)

        Schedule.where(course_id: course_ids)
                .or(Schedule.where(course_id: nil, course: legacy_course_codes(course_ids)))
                .or(Schedule.where(id: schedule_ids))
                .distinct
      end

      def enrolled_course_ids
        current_user.active_enrollments.where.not(course_id: nil).pluck(:course_id)
      end

      def legacy_course_codes(course_ids)
        Course.where(id: course_ids).map(&:full_code)
      end

      def reminder_params
        if params[:reminder].present?
          params.expect(reminder: [ :minutes_before ])
        else
          params.permit(:minutes_before)
        end
      end

      def serialize_reminder(reminder)
        {
          id: reminder.id,
          schedule_id: reminder.schedule_id,
          minutes_before: reminder.minutes_before,
          label: reminder.time_label
        }
      end
    end
  end
end
