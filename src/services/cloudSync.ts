import { getSupabaseClient } from './supabase';
import {
  Subject,
  StudyLog,
  Supplement,
  DailySupplementLog,
  SubjectNote,
  StudyReminder,
  LifeField,
  FieldLog,
} from '../types';

export interface AppCloudData {
  subjects: Subject[];
  studyLogs: StudyLog[];
  supplements: Supplement[];
  supplementLogs: Record<string, DailySupplementLog>;
  notes: SubjectNote[];
  reminders: StudyReminder[];
  lifeFields: LifeField[];
  fieldLogs: FieldLog[];
}

/**
 * Upload all local user data to Supabase PostgreSQL database
 */
export async function uploadUserDataToCloud(
  userId: string,
  data: AppCloudData
): Promise<{ success: boolean; error?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { success: false, error: 'Supabase client not connected' };

  try {
    // 1. Upsert Subjects
    if (data.subjects.length > 0) {
      const formattedSubjects = data.subjects.map((s) => ({
        id: s.id,
        user_id: userId,
        name: s.name,
        category: s.category,
        color: s.color,
        description: s.description || '',
        target_daily_hours: s.targetDailyHours,
        syllabus: s.syllabus || [],
        created_at: s.createdAt,
      }));
      const { error } = await supabase.from('subjects').upsert(formattedSubjects, { onConflict: 'user_id, id' });
      if (error) console.warn('Supabase subjects upload error:', error);
    }

    // 2. Upsert Study Logs
    if (data.studyLogs.length > 0) {
      const formattedStudyLogs = data.studyLogs.map((l) => ({
        id: l.id,
        user_id: userId,
        subject_id: l.subjectId,
        date: l.date,
        hours: l.hours,
        notes: l.notes || '',
        topics_covered: l.topicsCovered || [],
        timestamp: l.timestamp,
      }));
      const { error } = await supabase.from('study_logs').upsert(formattedStudyLogs, { onConflict: 'user_id, id' });
      if (error) console.warn('Supabase study_logs upload error:', error);
    }

    // 3. Upsert Supplements
    if (data.supplements.length > 0) {
      const formattedSupplements = data.supplements.map((s) => ({
        id: s.id,
        user_id: userId,
        name: s.name,
        dosage: s.dosage,
        timing: s.timing,
        icon: s.icon,
        description: s.description || '',
        category: s.category,
      }));
      const { error } = await supabase.from('supplements').upsert(formattedSupplements, { onConflict: 'user_id, id' });
      if (error) console.warn('Supabase supplements upload error:', error);
    }

    // 4. Upsert Daily Supplement Logs
    const supplementLogList = Object.values(data.supplementLogs);
    if (supplementLogList.length > 0) {
      const formattedSuppLogs = supplementLogList.map((sl) => ({
        user_id: userId,
        date: sl.date,
        taken_supplement_ids: sl.takenSupplementIds,
        water_glasses: sl.waterGlasses,
        sleep_hours: sl.sleepHours,
        energy_level: sl.energyLevel ?? 3,
      }));
      const { error } = await supabase.from('daily_supplement_logs').upsert(formattedSuppLogs, { onConflict: 'user_id, date' });
      if (error) console.warn('Supabase supplement_logs upload error:', error);
    }

    // 5. Upsert Notes
    if (data.notes.length > 0) {
      const formattedNotes = data.notes.map((n) => ({
        id: n.id,
        user_id: userId,
        subject_id: n.subjectId,
        title: n.title,
        content: n.content,
        category: n.category,
        tags: n.tags || [],
        updated_at: n.updatedAt,
      }));
      const { error } = await supabase.from('notes').upsert(formattedNotes, { onConflict: 'user_id, id' });
      if (error) console.warn('Supabase notes upload error:', error);
    }

    // 6. Upsert Reminders
    if (data.reminders.length > 0) {
      const formattedReminders = data.reminders.map((r) => ({
        id: r.id,
        user_id: userId,
        time: r.time,
        label: r.label,
        enabled: r.enabled,
        days: r.days,
      }));
      const { error } = await supabase.from('reminders').upsert(formattedReminders, { onConflict: 'user_id, id' });
      if (error) console.warn('Supabase reminders upload error:', error);
    }

    // 7. Upsert Life Fields
    if (data.lifeFields.length > 0) {
      const formattedLifeFields = data.lifeFields.map((f) => ({
        id: f.id,
        user_id: userId,
        name: f.name,
        category: f.category,
        icon: f.icon,
        color: f.color,
        description: f.description,
        core_topics: f.coreTopics || [],
        recommended_resources: f.recommendedResources || [],
        target_weekly_minutes: f.targetWeeklyMinutes || 90,
        created_at: f.createdAt,
      }));
      const { error } = await supabase.from('life_fields').upsert(formattedLifeFields, { onConflict: 'user_id, id' });
      if (error) console.warn('Supabase life_fields upload error:', error);
    }

    // 8. Upsert Field Logs
    if (data.fieldLogs.length > 0) {
      const formattedFieldLogs = data.fieldLogs.map((fl) => ({
        id: fl.id,
        user_id: userId,
        field_id: fl.fieldId,
        date: fl.date,
        minutes: fl.minutes,
        notes: fl.notes || '',
        resource_used: fl.resourceUsed || '',
        timestamp: fl.timestamp,
      }));
      const { error } = await supabase.from('field_logs').upsert(formattedFieldLogs, { onConflict: 'user_id, id' });
      if (error) console.warn('Supabase field_logs upload error:', error);
    }

    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown cloud sync error';
    return { success: false, error: message };
  }
}

/**
 * Fetch all user data from Supabase PostgreSQL database
 */
export async function downloadUserDataFromCloud(userId: string): Promise<{
  data: Partial<AppCloudData> | null;
  hasCloudData: boolean;
  error?: string;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) return { data: null, hasCloudData: false, error: 'Supabase client not connected' };

  try {
    const [
      subjectsRes,
      studyLogsRes,
      supplementsRes,
      supplementLogsRes,
      notesRes,
      remindersRes,
      lifeFieldsRes,
      fieldLogsRes,
    ] = await Promise.all([
      supabase.from('subjects').select('*').eq('user_id', userId),
      supabase.from('study_logs').select('*').eq('user_id', userId),
      supabase.from('supplements').select('*').eq('user_id', userId),
      supabase.from('daily_supplement_logs').select('*').eq('user_id', userId),
      supabase.from('notes').select('*').eq('user_id', userId),
      supabase.from('reminders').select('*').eq('user_id', userId),
      supabase.from('life_fields').select('*').eq('user_id', userId),
      supabase.from('field_logs').select('*').eq('user_id', userId),
    ]);

    const subjects: Subject[] = (subjectsRes.data || []).map((s: any) => ({
      id: s.id,
      name: s.name,
      category: s.category,
      color: s.color,
      description: s.description,
      targetDailyHours: Number(s.target_daily_hours),
      syllabus: s.syllabus || [],
      createdAt: s.created_at,
    }));

    const studyLogs: StudyLog[] = (studyLogsRes.data || []).map((l: any) => ({
      id: l.id,
      subjectId: l.subject_id,
      date: l.date,
      hours: Number(l.hours),
      notes: l.notes,
      topicsCovered: l.topics_covered || [],
      timestamp: Number(l.timestamp),
    }));

    const supplements: Supplement[] = (supplementsRes.data || []).map((s: any) => ({
      id: s.id,
      name: s.name,
      dosage: s.dosage,
      timing: s.timing,
      icon: s.icon,
      description: s.description,
      category: s.category,
    }));

    const supplementLogs: Record<string, DailySupplementLog> = {};
    (supplementLogsRes.data || []).forEach((sl: any) => {
      supplementLogs[sl.date] = {
        date: sl.date,
        takenSupplementIds: sl.taken_supplement_ids || [],
        waterGlasses: Number(sl.water_glasses || 0),
        sleepHours: Number(sl.sleep_hours || 7),
        energyLevel: Number(sl.energy_level || 3),
      };
    });

    const notes: SubjectNote[] = (notesRes.data || []).map((n: any) => ({
      id: n.id,
      subjectId: n.subject_id,
      title: n.title,
      content: n.content,
      category: n.category,
      tags: n.tags || [],
      updatedAt: n.updated_at,
    }));

    const reminders: StudyReminder[] = (remindersRes.data || []).map((r: any) => ({
      id: r.id,
      time: r.time,
      label: r.label,
      enabled: Boolean(r.enabled),
      days: r.days || [],
    }));

    const lifeFields: LifeField[] = (lifeFieldsRes.data || []).map((f: any) => ({
      id: f.id,
      name: f.name,
      category: f.category,
      icon: f.icon,
      color: f.color,
      description: f.description,
      coreTopics: f.core_topics || [],
      recommendedResources: f.recommended_resources || [],
      targetWeeklyMinutes: Number(f.target_weekly_minutes || 90),
      createdAt: f.created_at,
    }));

    const fieldLogs: FieldLog[] = (fieldLogsRes.data || []).map((fl: any) => ({
      id: fl.id,
      fieldId: fl.field_id,
      date: fl.date,
      minutes: Number(fl.minutes),
      notes: fl.notes,
      resourceUsed: fl.resource_used,
      timestamp: Number(fl.timestamp),
    }));

    const hasCloudData =
      subjects.length > 0 ||
      studyLogs.length > 0 ||
      Object.keys(supplementLogs).length > 0 ||
      notes.length > 0;

    return {
      data: {
        subjects,
        studyLogs,
        supplements,
        supplementLogs,
        notes,
        reminders,
        lifeFields,
        fieldLogs,
      },
      hasCloudData,
    };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Unknown fetch error';
    return { data: null, hasCloudData: false, error: message };
  }
}
