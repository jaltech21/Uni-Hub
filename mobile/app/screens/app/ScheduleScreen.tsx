/**
 * ScheduleScreen — tutors create course class sessions; students view only.
 */

import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import SelectField from "@components/SelectField";
import scheduleService from "@services/schedules";
import tutorCoursesService from "@services/tutorCourses";
import { useAuth } from "@context/AuthContext";
import { Schedule, ScheduleReminder, TutorCourse } from "@app/types";

const palette = {
  ink: "#172033",
  muted: "#667085",
  surface: "#ffffff",
  background: "#f5f7fb",
  primary: "#3b5bfd",
  lavender: "#eef0ff",
  green: "#0e9f6e",
  greenSoft: "#e8f8f1",
  accent: "#f04438",
  accentSoft: "#fee4e2",
  border: "#e7eaf2",
};

const dayShorthand: Record<string, string> = {
  Sunday: "Sun",
  Monday: "Mon",
  Tuesday: "Tue",
  Wednesday: "Wed",
  Thursday: "Thu",
  Friday: "Fri",
  Saturday: "Sat",
};

const reminderOptions = [
  { value: "15", label: "15 minutes before" },
  { value: "30", label: "30 minutes before" },
  { value: "60", label: "1 hour before" },
  { value: "1440", label: "1 day before" },
];

function reminderLabel(minutes?: number | null): string {
  if (minutes === 60) return "1 hour before";
  if (minutes === 1440) return "1 day before";
  if (minutes) return `${minutes} min before`;
  return "Set reminder";
}

function toDateInputValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function tomorrow(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return toDateInputValue(date);
}

function isValidDateInput(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(year, month - 1, day);
  return (
    parsed.getFullYear() === year &&
    parsed.getMonth() === month - 1 &&
    parsed.getDate() === day
  );
}

function isTodayOrFuture(value: string): boolean {
  const [year, month, day] = value.trim().split("-").map(Number);
  const chosen = new Date(year, month - 1, day);
  chosen.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return chosen >= today;
}

function formatDateLabel(value?: string): string | null {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

interface ReminderCardProps {
  item: Schedule;
  isStudent: boolean;
  onOpenReminder: (schedule: Schedule) => void;
}

function ReminderControl({ item, isStudent, onOpenReminder }: ReminderCardProps) {
  if (!isStudent) return null;
  const reminder = item.reminder;
  const enabled = item.reminders_enabled !== false;
  return (
    <Pressable
      style={[
        styles.reminderBtn,
        reminder && styles.reminderBtnActive,
        !enabled && styles.reminderBtnDisabled,
      ]}
      onPress={() => enabled && onOpenReminder(item)}
      disabled={!enabled}
      accessibilityState={{ disabled: !enabled }}
      accessibilityLabel={enabled ? "Set class reminder" : "Reminders unavailable"}
    >
      <Text
        style={[
          styles.reminderBtnText,
          reminder && styles.reminderBtnTextActive,
          !enabled && styles.reminderBtnTextDisabled,
        ]}
      >
        {!enabled
          ? "Reminders unavailable"
          : reminder
            ? `Reminder: ${reminderLabel(reminder.minutes_before)}`
            : "Set reminder"}
      </Text>
    </Pressable>
  );
}

function ScheduleCard({ item, isStudent, onOpenReminder }: ReminderCardProps) {
  const dayLabel = dayShorthand[item.day_name ?? ""] ?? item.day_name ?? item.day_of_week;
  const dateLabel = formatDateLabel(item.class_date);
  return (
    <View style={styles.card}>
      <View style={styles.cardLeft}>
        <View style={styles.dayBadge}>
          <Text style={styles.dayBadgeText}>{dayLabel}</Text>
        </View>
        <View style={styles.cardDot} />
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.cardTitle}>{item.title}</Text>
        <Text style={styles.cardSub}>
          {[item.course_name, dateLabel].filter(Boolean).join(" · ")}
        </Text>
        <View style={styles.cardMeta}>
          <Text style={styles.metaText}>
            {item.start_time?.slice(0, 5)} – {item.end_time?.slice(0, 5)}
          </Text>
          {item.location ? (
            <>
              <Text style={styles.metaSep}>·</Text>
              <Text style={styles.metaText}>{item.location}</Text>
            </>
          ) : null}
        </View>
        <ReminderControl item={item} isStudent={isStudent} onOpenReminder={onOpenReminder} />
      </View>
    </View>
  );
}

function BrowseCard({ item, isStudent, onOpenReminder }: ReminderCardProps) {
  const dateLabel = formatDateLabel(item.class_date);
  return (
    <View style={styles.browseCard}>
      <View style={styles.browseCardBody}>
        <Text style={styles.browseCardTitle}>{item.title}</Text>
        {item.course_name ? (
          <Text style={styles.browseCardSub}>{item.course_name}</Text>
        ) : null}
        <Text style={styles.browseCardMeta}>
          {[dateLabel, item.start_time?.slice(0, 5), item.end_time?.slice(0, 5)]
            .filter(Boolean)
            .join(" · ")}
          {item.instructor_name ? ` · ${item.instructor_name}` : ""}
        </Text>
        {item.location ? (
          <Text style={styles.browseCardMeta}>{item.location}</Text>
        ) : null}
        <ReminderControl item={item} isStudent={isStudent} onOpenReminder={onOpenReminder} />
      </View>
    </View>
  );
}

export default function ScheduleScreen() {
  const { isStudent, isTeacher } = useAuth();
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [courses, setCourses] = useState<TutorCourse[]>([]);
  const [coursesLoading, setCoursesLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    title: "",
    courseId: "",
    classDate: tomorrow(),
    start: "09:00",
    end: "10:00",
    room: "",
  });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [browseOpen, setBrowseOpen] = useState(false);
  const [browseList, setBrowseList] = useState<Schedule[]>([]);
  const [browseLoading, setBrowseLoading] = useState(false);

  const [reminderTarget, setReminderTarget] = useState<Schedule | null>(null);
  const [reminderMinutes, setReminderMinutes] = useState("30");
  const [reminderSaving, setReminderSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      setError(null);
      const data = await scheduleService.list();
      setSchedules(data);
    } catch (e: any) {
      setError(e.message ?? "Could not load schedules");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const loadCourses = useCallback(async () => {
    if (!isTeacher) return;
    setCoursesLoading(true);
    try {
      const data = await tutorCoursesService.index();
      setCourses(data ?? []);
    } catch (e: any) {
      Alert.alert("Could not load courses", e.message ?? "Please try again.");
    } finally {
      setCoursesLoading(false);
    }
  }, [isTeacher]);

  const courseOptions = courses.map((course) => ({
    value: String(course.id),
    label: course.full_code
      ? `${course.full_code} · ${course.name}`
      : course.name,
  }));

  const openBrowse = useCallback(async () => {
    setBrowseOpen(true);
    setBrowseLoading(true);
    setBrowseList([]);
    try {
      const data = await scheduleService.browse();
      setBrowseList(data);
    } catch (e: any) {
      Alert.alert("Could not load schedules", e.message ?? "Please try again.");
    } finally {
      setBrowseLoading(false);
    }
  }, []);

  const onRefresh = () => {
    setRefreshing(true);
    load();
  };

  const openModal = () => {
    setForm({
      title: "",
      courseId: courses[0] ? String(courses[0].id) : "",
      classDate: tomorrow(),
      start: "09:00",
      end: "10:00",
      room: "",
    });
    setFormError(null);
    setModalOpen(true);
    void loadCourses();
  };

  const isValidTime = (value: string) => /^([01]?\d|2[0-3]):[0-5]\d$/.test(value.trim());

  const handleSave = async () => {
    const title = form.title.trim();
    const courseId = Number(form.courseId);
    const classDate = form.classDate.trim();
    const start = form.start.trim();
    const end = form.end.trim();
    const room = form.room.trim();

    if (!courseId) {
      setFormError("Choose one of your approved courses.");
      return;
    }
    if (!title) {
      setFormError("Give the class a title.");
      return;
    }
    if (!isValidDateInput(classDate) || !isTodayOrFuture(classDate)) {
      setFormError("Choose a valid date today or later (YYYY-MM-DD).");
      return;
    }
    if (!isValidTime(start) || !isValidTime(end)) {
      setFormError("Use 24-hour times like 09:00 and 10:30.");
      return;
    }
    if (start >= end) {
      setFormError("The end time must be after the start time.");
      return;
    }
    if (!room) {
      setFormError("Add a room or place for the class.");
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      await scheduleService.create({
        title,
        course_id: courseId,
        class_date: classDate,
        start_time: start,
        end_time: end,
        room,
      });
      setModalOpen(false);
      await load();
      Alert.alert("Class scheduled", "Enrolled students have been notified.");
    } catch (e: any) {
      setFormError(e.message ?? "Could not schedule the class. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const openReminder = (schedule: Schedule) => {
    if (schedule.reminders_enabled === false) return;
    setReminderTarget(schedule);
    setReminderMinutes(String(schedule.reminder?.minutes_before ?? 30));
  };

  const applyReminder = (scheduleId: number, reminder: ScheduleReminder | null) => {
    const update = (item: Schedule) =>
      item.id === scheduleId ? { ...item, reminder } : item;
    setSchedules((current) => current.map(update));
    setBrowseList((current) => current.map(update));
  };

  const saveReminder = async () => {
    if (!reminderTarget) return;
    setReminderSaving(true);
    try {
      const minutesBefore = Number(reminderMinutes);
      const reminder = await scheduleService.setReminder(reminderTarget.id, minutesBefore);
      applyReminder(reminderTarget.id, reminder);
      setReminderTarget(null);
      Alert.alert("Reminder set", `You'll be notified ${reminderLabel(minutesBefore).toLowerCase()}.`);
    } catch (e: any) {
      Alert.alert("Could not set reminder", e.message ?? "Please try again.");
    } finally {
      setReminderSaving(false);
    }
  };

  const removeReminder = async () => {
    if (!reminderTarget) return;
    setReminderSaving(true);
    try {
      await scheduleService.removeReminder(reminderTarget.id);
      applyReminder(reminderTarget.id, null);
      setReminderTarget(null);
      Alert.alert("Reminder removed");
    } catch (e: any) {
      Alert.alert("Could not remove reminder", e.message ?? "Please try again.");
    } finally {
      setReminderSaving(false);
    }
  };

  const header = (
    <>
      <View style={styles.headRow}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>YOUR ACADEMIC CALENDAR</Text>
          <Text style={styles.title}>Schedule</Text>
          <Text style={styles.subtitle}>
            {isTeacher
              ? "Schedule classes for the courses you teach."
              : "View the classes scheduled for your courses."}
          </Text>
        </View>
        {isTeacher ? (
          <Pressable style={styles.addBtn} onPress={openModal} accessibilityLabel="Add class session">
            <Text style={styles.addBtnText}>+ Add class</Text>
          </Pressable>
        ) : null}
      </View>

      {isStudent ? (
        <Pressable
          style={styles.browseBtn}
          onPress={openBrowse}
          accessibilityLabel="Browse my course schedules"
        >
          <Text style={styles.browseBtnText}>Browse course schedules</Text>
        </Pressable>
      ) : null}

      <View style={styles.dateCard}>
        <Text style={styles.dateDay}>
          {new Date().getDate().toString().padStart(2, "0")}
        </Text>
        <View>
          <Text style={styles.dateMonth}>
            {new Date()
              .toLocaleDateString(undefined, { month: "long" })
              .toUpperCase()}
          </Text>
          <Text style={styles.dateWeekday}>
            {new Date().toLocaleDateString(undefined, { weekday: "long" })} · Today
          </Text>
        </View>
      </View>
    </>
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={palette.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>{error}</Text>
        <Pressable
          style={styles.retryBtn}
          onPress={() => {
            setLoading(true);
            load();
          }}
        >
          <Text style={styles.retryBtnText}>Retry</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <>
      <FlatList
        style={styles.container}
        contentContainerStyle={styles.content}
        data={schedules}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={header}
        renderItem={({ item }) => (
          <ScheduleCard
            item={item}
            isStudent={isStudent}
            onOpenReminder={openReminder}
          />
        )}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[palette.primary]}
            tintColor={palette.primary}
          />
        }
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={styles.emptyIcon}>&#9633;</Text>
            <Text style={styles.emptyTitle}>Your day is clear</Text>
            <Text style={styles.emptyText}>
              {isTeacher
                ? "Schedule a class to start building the course calendar."
                : "No classes have been scheduled for your courses yet."}
            </Text>
            {isTeacher ? (
              <Pressable style={styles.emptyBtn} onPress={openModal}>
                <Text style={styles.emptyBtnText}>Schedule a class</Text>
              </Pressable>
            ) : null}
          </View>
        }
      />

      <Modal
        visible={modalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={styles.modalTitle}>Schedule a class</Text>
              <Text style={styles.modalHint}>
                Only approved courses are listed. Students enrolled in the
                course are notified when you save.
              </Text>

              <SelectField
                label="Course"
                value={form.courseId}
                options={courseOptions}
                onChange={(value) => setForm((f) => ({ ...f, courseId: value }))}
                placeholder={
                  courseOptions.length ? "Select a course" : "No approved courses"
                }
                help="Only courses you are approved to teach are listed."
                disabled={coursesLoading}
              />

              <Text style={styles.inputLabel}>Title</Text>
              <TextInput
                style={styles.input}
                value={form.title}
                onChangeText={(t) => setForm((f) => ({ ...f, title: t }))}
                placeholder="e.g. Week 1 Lecture"
                placeholderTextColor="#adb5bd"
              />

              <Text style={styles.inputLabel}>Class date (YYYY-MM-DD)</Text>
              <TextInput
                style={styles.input}
                value={form.classDate}
                onChangeText={(t) => setForm((f) => ({ ...f, classDate: t }))}
                placeholder="2026-11-27"
                placeholderTextColor="#adb5bd"
                keyboardType="numbers-and-punctuation"
                maxLength={10}
              />

              <View style={styles.timeRow}>
                <View style={styles.timeField}>
                  <Text style={styles.inputLabel}>Start (24h)</Text>
                  <TextInput
                    style={styles.input}
                    value={form.start}
                    onChangeText={(t) => setForm((f) => ({ ...f, start: t }))}
                    placeholder="09:00"
                    placeholderTextColor="#adb5bd"
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                  />
                </View>
                <View style={styles.timeField}>
                  <Text style={styles.inputLabel}>End (24h)</Text>
                  <TextInput
                    style={styles.input}
                    value={form.end}
                    onChangeText={(t) => setForm((f) => ({ ...f, end: t }))}
                    placeholder="10:30"
                    placeholderTextColor="#adb5bd"
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                  />
                </View>
              </View>

              <Text style={styles.inputLabel}>Room / place</Text>
              <TextInput
                style={styles.input}
                value={form.room}
                onChangeText={(t) => setForm((f) => ({ ...f, room: t }))}
                placeholder="e.g. Room A101"
                placeholderTextColor="#adb5bd"
              />

              {formError ? (
                <View style={styles.formErrorWrap}>
                  <Text style={styles.formError}>{formError}</Text>
                </View>
              ) : null}

              <View style={styles.modalActions}>
                <Pressable style={styles.modalCancel} onPress={() => setModalOpen(false)}>
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.modalSave, saving && styles.modalDisabled]}
                  onPress={handleSave}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.modalSaveText}>Save class</Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {isStudent ? (
        <Modal
          visible={browseOpen}
          animationType="slide"
          transparent
          onRequestClose={() => setBrowseOpen(false)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalSheet}>
              <View style={styles.browseHead}>
                <Text style={styles.modalTitle}>Course schedules</Text>
                <Pressable
                  style={styles.browseClose}
                  onPress={() => setBrowseOpen(false)}
                  accessibilityLabel="Close course schedules"
                >
                  <Text style={styles.browseCloseText}>Close</Text>
                </Pressable>
              </View>
              <Text style={styles.readonlyNote}>Schedules are read-only for students.</Text>

              {browseLoading ? (
                <View style={styles.browseLoader}>
                  <ActivityIndicator size="large" color={palette.primary} />
                </View>
              ) : browseList.length === 0 ? (
                <View style={styles.browseEmpty}>
                  <Text style={styles.browseEmptyTitle}>No classes scheduled</Text>
                  <Text style={styles.browseEmptyText}>
                    Your courses do not have any class sessions yet.
                  </Text>
                </View>
              ) : (
                <FlatList
                  data={browseList}
                  keyExtractor={(item) => String(item.id)}
                  contentContainerStyle={styles.browseList}
                  renderItem={({ item }) => (
                    <BrowseCard
                      item={item}
                      isStudent={isStudent}
                      onOpenReminder={openReminder}
                    />
                  )}
                />
              )}
            </View>
          </View>
        </Modal>
      ) : null}

      {isStudent && reminderTarget ? (
        <Modal
          visible
          animationType="slide"
          transparent
          onRequestClose={() => setReminderTarget(null)}
        >
          <View style={styles.modalOverlay}>
            <View style={styles.modalSheet}>
              <View style={styles.browseHead}>
                <Text style={styles.modalTitle}>Class reminder</Text>
                <Pressable
                  style={styles.browseClose}
                  onPress={() => setReminderTarget(null)}
                  accessibilityLabel="Close reminder settings"
                >
                  <Text style={styles.browseCloseText}>Close</Text>
                </Pressable>
              </View>
              <Text style={styles.modalHint}>
                {reminderTarget.title} · {reminderLabel(reminderTarget.reminder?.minutes_before)}
              </Text>
              <SelectField
                label="Remind me"
                value={reminderMinutes}
                options={reminderOptions}
                onChange={setReminderMinutes}
                help="Reminders arrive in the app and by email."
              />
              <View style={styles.modalActions}>
                <Pressable
                  style={styles.modalCancel}
                  onPress={() => setReminderTarget(null)}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.modalSave, reminderSaving && styles.modalDisabled]}
                  onPress={saveReminder}
                  disabled={reminderSaving}
                >
                  {reminderSaving ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.modalSaveText}>Save reminder</Text>
                  )}
                </Pressable>
              </View>
              {reminderTarget.reminder ? (
                <Pressable
                  style={styles.removeReminderBtn}
                  onPress={removeReminder}
                  disabled={reminderSaving}
                >
                  <Text style={styles.removeReminderText}>Remove reminder</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        </Modal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: palette.background },
  content: { padding: 20, paddingBottom: 48 },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: palette.background,
  },
  headRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  eyebrow: {
    color: palette.muted,
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1,
    marginBottom: 4,
  },
  title: { color: palette.ink, fontSize: 27, fontWeight: "800" },
  subtitle: { color: palette.muted, fontSize: 14, marginTop: 6 },
  addBtn: {
    backgroundColor: palette.primary,
    borderRadius: 11,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 6,
  },
  addBtnText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  browseBtn: {
    alignSelf: "flex-start",
    backgroundColor: palette.greenSoft,
    borderColor: "#bcebd1",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 9,
    marginBottom: 16,
  },
  browseBtnText: { color: palette.green, fontSize: 13, fontWeight: "700" },
  dateCard: {
    alignItems: "center",
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 16,
    borderWidth: 1,
    flexDirection: "row",
    padding: 17,
    marginBottom: 22,
  },
  dateDay: {
    color: palette.primary,
    fontSize: 34,
    fontWeight: "800",
    marginRight: 14,
  },
  dateMonth: {
    color: palette.muted,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
  },
  dateWeekday: { color: palette.ink, fontSize: 14, fontWeight: "700", marginTop: 4 },
  card: {
    flexDirection: "row",
    backgroundColor: palette.surface,
    borderColor: palette.border,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 12,
    padding: 14,
  },
  cardLeft: { alignItems: "center", marginRight: 12 },
  dayBadge: {
    backgroundColor: palette.lavender,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 6,
  },
  dayBadgeText: { color: palette.primary, fontSize: 11, fontWeight: "800" },
  cardDot: {
    backgroundColor: palette.primary,
    borderRadius: 4,
    height: 8,
    width: 8,
  },
  cardBody: { flex: 1 },
  cardTitle: { fontSize: 15, fontWeight: "700", color: palette.ink },
  cardSub: { fontSize: 12, color: palette.muted, marginTop: 3 },
  cardMeta: { flexDirection: "row", alignItems: "center", marginTop: 6 },
  metaText: { fontSize: 12, color: "#495057", fontWeight: "600" },
  metaSep: { color: palette.muted, fontSize: 12, marginHorizontal: 5 },
  reminderBtn: {
    alignSelf: "flex-start",
    backgroundColor: "#f1f3f5",
    borderRadius: 8,
    marginTop: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  reminderBtnActive: { backgroundColor: palette.lavender },
  reminderBtnDisabled: { opacity: 0.55 },
  reminderBtnText: { color: "#495057", fontSize: 11, fontWeight: "700" },
  reminderBtnTextActive: { color: palette.primary },
  reminderBtnTextDisabled: { color: palette.muted },
  removeReminderBtn: { alignItems: "center", marginTop: 14, paddingVertical: 10 },
  removeReminderText: { color: palette.accent, fontSize: 13, fontWeight: "700" },
  emptyCard: {
    alignItems: "center",
    backgroundColor: palette.surface,
    borderRadius: 16,
    padding: 28,
    marginTop: 8,
  },
  emptyIcon: { color: palette.primary, fontSize: 39 },
  emptyTitle: { color: palette.ink, fontSize: 16, fontWeight: "800", marginTop: 12 },
  emptyText: {
    color: palette.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 6,
    textAlign: "center",
  },
  emptyBtn: {
    backgroundColor: palette.primary,
    borderRadius: 9,
    marginTop: 18,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  emptyBtnText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  errorText: { color: palette.accent, fontSize: 15, marginBottom: 12 },
  retryBtn: {
    backgroundColor: palette.primary,
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },
  retryBtnText: { color: "#fff", fontWeight: "700" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "flex-end" },
  modalSheet: {
    backgroundColor: palette.surface,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: "90%",
    padding: 24,
    paddingBottom: 40,
  },
  modalTitle: { fontSize: 19, fontWeight: "800", color: palette.ink },
  modalHint: { fontSize: 13, color: palette.muted, marginTop: 6, marginBottom: 8, lineHeight: 19 },
  inputLabel: { fontSize: 12, fontWeight: "700", color: palette.ink, marginTop: 14, marginBottom: 6 },
  input: {
    backgroundColor: "#f5f7fb",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: palette.border,
    padding: 12,
    fontSize: 14,
    color: palette.ink,
  },
  timeRow: { flexDirection: "row", gap: 12 },
  timeField: { flex: 1 },
  formErrorWrap: {
    backgroundColor: palette.accentSoft,
    borderRadius: 9,
    marginTop: 14,
    padding: 11,
  },
  formError: { color: palette.accent, fontSize: 12, fontWeight: "600" },
  modalActions: { flexDirection: "row", gap: 10, marginTop: 22 },
  modalCancel: {
    flex: 1,
    backgroundColor: "#f1f3f5",
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
  },
  modalCancelText: { color: "#495057", fontWeight: "700" },
  modalSave: {
    flex: 1,
    backgroundColor: palette.primary,
    borderRadius: 10,
    paddingVertical: 13,
    alignItems: "center",
  },
  modalDisabled: { opacity: 0.6 },
  modalSaveText: { color: "#fff", fontWeight: "700" },
  browseHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  browseClose: {
    backgroundColor: "#f1f3f5",
    borderRadius: 9,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  browseCloseText: { color: "#495057", fontSize: 13, fontWeight: "700" },
  readonlyNote: { color: palette.muted, fontSize: 12, marginBottom: 14 },
  browseLoader: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
  },
  browseEmpty: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 40,
  },
  browseEmptyTitle: {
    color: palette.ink,
    fontSize: 16,
    fontWeight: "800",
  },
  browseEmptyText: {
    color: palette.muted,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
    textAlign: "center",
  },
  browseList: { paddingBottom: 12 },
  browseCard: {
    backgroundColor: "#f8f9ff",
    borderColor: palette.border,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 10,
    padding: 14,
  },
  browseCardBody: { flex: 1 },
  browseCardTitle: { color: palette.ink, fontSize: 15, fontWeight: "700" },
  browseCardSub: { color: palette.muted, fontSize: 12, marginTop: 3 },
  browseCardMeta: { color: "#6c757d", fontSize: 11, marginTop: 6, lineHeight: 16 },
});
