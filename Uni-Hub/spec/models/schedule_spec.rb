require 'rails_helper'

RSpec.describe Schedule, type: :model do
  let(:department) { create(:department) }
  let(:course) { create(:course, department: department) }
  let(:instructor) { create(:user, :teacher) }

  let(:schedule) do
    create(:schedule,
           user: instructor,
           instructor: instructor,
           course_id: course.id,
           class_date: Date.current + 1,
           department: department)
  end

  before do
    TutorCourseAssignment.create!(course: course, tutor: create(:user, :tutor), status: "approved")
  end

  describe "#past?" do
    it "is false for a class on a future date" do
      expect(schedule.past?).to be(false)
    end

    it "is true when the class date has passed" do
      schedule.update_column(:class_date, Date.current - 1)

      expect(schedule.reload.past?).to be(true)
    end

    it "is true when today's class has already started" do
      schedule.update!(class_date: Date.current, start_time: 2.hours.ago, end_time: 1.hour.ago)

      expect(schedule.past?).to be(true)
    end

    it "is false when today's class has not started yet" do
      schedule.update!(class_date: Date.current, start_time: 2.hours.from_now, end_time: 3.hours.from_now)

      expect(schedule.past?).to be(false)
    end
  end

  describe "#reminders_enabled?" do
    it "is enabled for an upcoming class" do
      expect(schedule.reminders_enabled?).to be(true)
    end

    it "is disabled for a past class" do
      schedule.update_column(:class_date, Date.current - 1)

      expect(schedule.reload.reminders_enabled?).to be(false)
    end

    it "is disabled for a cancelled class" do
      schedule.update!(cancelled_at: Time.current)

      expect(schedule.reminders_enabled?).to be(false)
    end
  end

  describe "#roster_students" do
    it "includes students actively enrolled in the course" do
      student = create(:user, department: department)
      create(:enrollment, user: student, course: course)

      expect(schedule.roster_students).to contain_exactly(student)
      expect(schedule.student_count).to eq(1)
    end

    it "excludes pending course enrollments" do
      student = create(:user, department: department)
      create(:enrollment, :pending, user: student, course: course)

      expect(schedule.roster_students).to be_empty
      expect(schedule.student_count).to eq(0)
    end

    it "counts a student once when both an enrollment and a participant record exist" do
      student = create(:user, department: department)
      create(:enrollment, user: student, course: course)
      ScheduleParticipant.create!(schedule: schedule, user: student, role: "student")

      expect(schedule.roster_students).to contain_exactly(student)
      expect(schedule.student_count).to eq(1)
    end
  end
end
