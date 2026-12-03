require "rails_helper"

RSpec.describe "Api::V1::ScheduleReminders", type: :request do
  let(:password) { "Password1!" }
  let!(:department) { Department.create!(name: "Computer Science", code: "CS") }
  let!(:tutor) do
    User.create!(
      email: "reminder.tutor@example.com", password: password, password_confirmation: password,
      first_name: "Tam", last_name: "Tutor", username: "remindertutor", role: "tutor"
    )
  end
  let!(:student) do
    User.create!(
      email: "reminder.student@example.com", password: password, password_confirmation: password,
      first_name: "Sam", last_name: "Student", username: "reminderstudent", role: "student",
      department: department, level: "year_1", program_of_study: "degree"
    )
  end
  let!(:course) do
    Course.create!(
      code: "101", name: "Intro to CS", credits: 3, duration_weeks: 16,
      department: department, level: "freshman", delivery_method: "in_person"
    )
  end
  let!(:approval) do
    TutorCourseAssignment.create!(course: course, tutor: tutor, status: "approved")
  end
  let!(:enrollment) do
    enrollment = Enrollment.create!(user: student, course: course)
    enrollment.update!(status: "active")
    enrollment
  end
  let!(:schedule) do
    Schedule.create!(
      user: tutor, instructor: tutor, course_id: course.id, title: "Week 1 Lecture",
      class_date: Date.current + 1, start_time: "09:00", end_time: "10:30", room: "Room A101"
    )
  end

  def headers_for(user)
    { "Authorization" => "Bearer #{JsonWebToken.encode({ sub: user.id, type: 'access' })}" }
  end

  def json_body
    JSON.parse(response.body)
  end

  def reminder_path
    "/api/v1/schedules/#{schedule.id}/reminder"
  end

  describe "GET /api/v1/schedules/:schedule_id/reminder" do
    it "returns null when no reminder is configured" do
      get reminder_path, headers: headers_for(student), as: :json

      expect(response).to have_http_status(:ok)
      expect(json_body["data"]).to be_nil
    end

    it "returns the current reminder" do
      reminder = ScheduleReminder.create!(user: student, schedule: schedule, minutes_before: 60)

      get reminder_path, headers: headers_for(student), as: :json

      expect(response).to have_http_status(:ok)
      expect(json_body["data"]).to eq(
        "id" => reminder.id,
        "schedule_id" => schedule.id,
        "minutes_before" => 60,
        "label" => "1 hour"
      )
    end
  end

  describe "POST /api/v1/schedules/:schedule_id/reminder" do
    it "creates a reminder with the default interval" do
      expect {
        post reminder_path, headers: headers_for(student), as: :json
      }.to change(ScheduleReminder, :count).by(1)

      expect(response).to have_http_status(:created)
      expect(json_body["data"]["minutes_before"]).to eq(30)
      expect(json_body["data"]["label"]).to eq("30 minutes")
    end

    it "upserts an existing reminder" do
      ScheduleReminder.create!(user: student, schedule: schedule, minutes_before: 15)

      expect {
        post reminder_path,
             params: { reminder: { minutes_before: 60 } },
             headers: headers_for(student),
             as: :json
      }.not_to change(ScheduleReminder, :count)

      expect(response).to have_http_status(:ok)
      expect(json_body["data"]["minutes_before"]).to eq(60)
      expect(student.schedule_reminders.reload.first.minutes_before).to eq(60)
    end

    it "rejects reminders for a class whose date has passed" do
      schedule.update_column(:class_date, Date.current - 1)

      expect {
        post reminder_path, headers: headers_for(student), as: :json
      }.not_to change(ScheduleReminder, :count)

      expect(response).to have_http_status(:unprocessable_entity)
      expect(json_body["error"]["code"]).to eq("SCHEDULE_PASSED")
    end

    it "rejects reminders for a class that already started today" do
      schedule.update!(class_date: Date.current, start_time: 2.hours.ago, end_time: 1.hour.ago)

      expect {
        post reminder_path, headers: headers_for(student), as: :json
      }.not_to change(ScheduleReminder, :count)

      expect(response).to have_http_status(:unprocessable_entity)
      expect(json_body["error"]["code"]).to eq("SCHEDULE_PASSED")
    end

    it "rejects reminders for a cancelled class" do
      schedule.update!(cancelled_at: Time.current)

      expect {
        post reminder_path, headers: headers_for(student), as: :json
      }.not_to change(ScheduleReminder, :count)

      expect(response).to have_http_status(:unprocessable_entity)
      expect(json_body["error"]["code"]).to eq("SCHEDULE_CANCELLED")
    end

    it "rejects unsupported intervals" do
      expect {
        post reminder_path,
             params: { minutes_before: 45 },
             headers: headers_for(student),
             as: :json
      }.not_to change(ScheduleReminder, :count)

      expect(response).to have_http_status(:unprocessable_entity)
      expect(json_body["error"]["code"]).to eq("VALIDATION_ERROR")
    end

    it "forbids tutors" do
      post reminder_path, headers: headers_for(tutor), as: :json

      expect(response).to have_http_status(:forbidden)
    end

    it "does not expose schedules outside the student's courses" do
      other_student = User.create!(
        email: "other.reminder.student@example.com", password: password,
        password_confirmation: password, first_name: "Other", last_name: "Student",
        username: "otherreminderstudent", role: "student",
        department: department, level: "year_1", program_of_study: "degree"
      )

      post reminder_path, headers: headers_for(other_student), as: :json

      expect(response).to have_http_status(:not_found)
    end
  end

  describe "DELETE /api/v1/schedules/:schedule_id/reminder" do
    it "still removes a reminder for a class that has passed" do
      ScheduleReminder.create!(user: student, schedule: schedule, minutes_before: 30)
      schedule.update_column(:class_date, Date.current - 1)

      expect {
        delete reminder_path, headers: headers_for(student), as: :json
      }.to change(ScheduleReminder, :count).by(-1)

      expect(response).to have_http_status(:ok)
    end

    it "removes the current reminder" do
      ScheduleReminder.create!(user: student, schedule: schedule, minutes_before: 30)

      expect {
        delete reminder_path, headers: headers_for(student), as: :json
      }.to change(ScheduleReminder, :count).by(-1)

      expect(response).to have_http_status(:ok)
      expect(json_body["success"]).to be(true)
    end

    it "returns not found when there is no reminder" do
      delete reminder_path, headers: headers_for(student), as: :json

      expect(response).to have_http_status(:not_found)
    end
  end

  describe "schedule payload" do
    it "includes the student's reminder in the schedule list" do
      ScheduleReminder.create!(user: student, schedule: schedule, minutes_before: 15)

      get "/api/v1/schedules", headers: headers_for(student), as: :json

      payload = json_body["data"].find { |item| item["id"] == schedule.id }
      expect(payload["reminder"]).to eq(
        "id" => ScheduleReminder.last.id,
        "schedule_id" => schedule.id,
        "minutes_before" => 15,
        "label" => "15 minutes"
      )
      expect(payload["reminders_enabled"]).to be(true)
    end

    it "flags past classes as having reminders disabled" do
      schedule.update_column(:class_date, Date.current - 1)

      get "/api/v1/schedules", headers: headers_for(student), as: :json

      payload = json_body["data"].find { |item| item["id"] == schedule.id }
      expect(payload["reminders_enabled"]).to be(false)
    end
  end
end
