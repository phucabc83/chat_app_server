// services/supaUploadService.ts
import { createClient } from '@supabase/supabase-js';

export class SupaUploadService {
  private supabase;

  constructor() {
    this.supabase = createClient(
      process.env.SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!, // dùng service key
      { auth: { persistSession: false } }
    );
  }

  async uploadImage({
    bucket,
    objectPath,
    buffer,
    contentType,
  }: {
    bucket: string;
    objectPath: string;
    buffer: Buffer;
    contentType: string;
  }): Promise<{ path: string; url: string }> {
    const { error } = await this.supabase.storage
      .from(bucket)
      .upload(objectPath, buffer, { contentType, upsert: false });

    if (error) throw error;

    const { data } = this.supabase.storage.from(bucket).getPublicUrl(objectPath);
    return { path: objectPath, url: data.publicUrl };
  }
}
