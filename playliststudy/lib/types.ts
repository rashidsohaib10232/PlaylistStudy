export interface Course {
  id: string;
  user_id: string;
  title: string;
  playlist_id: string;
  playlist_url: string;
  position: number;
  created_at: string;
}

export interface Video {
  id: string;
  course_id: string;
  video_id: string;
  title: string;
  position: number;
}

export interface Progress {
  user_id: string;
  video_id: string;
  watched: boolean;
  last_position_seconds: number;
  updated_at: string;
}

export interface Note {
  id: string;
  user_id: string;
  video_id: string;
  content: string;
  updated_at: string;
}

export interface TimelineItem {
  id: string;
  user_id: string;
  title: string;
  hours: number;
  start_date: string;
  end_date: string;
  semester: string | number;
  course_id: string | null;
  completed: boolean;
  completed_at: string | null;
  sort_order: number;
}

export type QueuedWrite =
  | {
      type: 'progress_upsert';
      payload: {
        user_id: string;
        video_id: string;
        watched: boolean;
        last_position_seconds: number;
        updated_at: string;
      };
    }
  | {
      type: 'note_upsert';
      payload: {
        id?: string;
        user_id: string;
        video_id: string;
        content: string;
        updated_at: string;
      };
    }
  | {
      type: 'timeline_update';
      itemId: string;
      patch: Partial<
        Pick<
          TimelineItem,
          'completed' | 'completed_at' | 'hours' | 'start_date' | 'end_date'
        >
      >;
    };

export interface CachedBundle {
  courses: Course[];
  videosByCourse: Record<string, Video[]>;
  progressByVideo: Record<string, Progress>;
  notesByVideo: Record<string, Note>;
  timelineItems: TimelineItem[];
  lastSyncedAt: string | null;
}

export interface CourseWithStats {
  course: Course;
  totalVideos: number;
  watchedVideos: number;
  ratio: number;
}
