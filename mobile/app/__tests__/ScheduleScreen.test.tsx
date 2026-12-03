import React from "react";
import { render } from "@testing-library/react-native";

import ScheduleScreen from "@screens/app/ScheduleScreen";

jest.setTimeout(120000);

const mockList = jest.fn();
const mockBrowse = jest.fn();

jest.mock("@services/schedules", () => ({
  __esModule: true,
  default: {
    list: (...args: unknown[]) => mockList(...args),
    browse: (...args: unknown[]) => mockBrowse(...args),
    create: jest.fn(),
    setReminder: jest.fn(),
    removeReminder: jest.fn(),
  },
}));

jest.mock("@services/tutorCourses", () => ({
  __esModule: true,
  default: { index: jest.fn() },
}));

jest.mock("@context/AuthContext", () => ({
  useAuth: () => ({ isStudent: true, isTeacher: false }),
}));

const upcoming = {
  id: 1,
  title: "Upcoming lecture",
  start_time: "09:00",
  end_time: "10:00",
  day_of_week: 1,
  day_name: "Monday",
  class_date: "2026-12-02",
  student_id: 10,
  reminders_enabled: true,
};

const past = {
  ...upcoming,
  id: 2,
  title: "Past lecture",
  class_date: "2020-01-01",
  reminders_enabled: false,
};

describe("ScheduleScreen reminder availability", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockList.mockResolvedValue([upcoming, past]);
    mockBrowse.mockResolvedValue([]);
  });

  it("keeps reminders available for upcoming classes", async () => {
    const { findByLabelText } = render(<ScheduleScreen />);

    const button = await findByLabelText("Set class reminder", undefined, { timeout: 10000 });
    expect(button.props.accessibilityState).toEqual({ disabled: false });
  });

  it("disables reminders for a class that has passed", async () => {
    const { findByLabelText } = render(<ScheduleScreen />);

    const button = await findByLabelText("Reminders unavailable", undefined, { timeout: 10000 });
    expect(button.props.accessibilityState).toEqual({ disabled: true });
  });
});
