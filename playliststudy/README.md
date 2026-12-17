# PlaylistStudy Mobile (Expo + React Native + TypeScript)

Mobile companion app for PlaylistStudy sharing the same Supabase database and user accounts as the web app.

## 1. Setup `.env`

Copy `.env.example` to `.env`:

```bash
cp .env.example .env
```

Fill in your existing Supabase project's **Project URL** and **anon public** key (never use `service_role`):

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
```

## 2. Supabase Redirect URL Setup (Google Login)

In your **Supabase Dashboard -> Authentication -> URL Configuration -> Redirect URLs**, add:

- `playliststudy://auth-callback` (required for the installed APK / production build)
- `exp://**` (or your Expo Go local URL shown in terminal, e.g. `exp://192.168.x.x:8081/--/auth-callback`, for testing Google OAuth in Expo Go)

Also ensure **Google** is enabled under **Authentication -> Providers -> Google**.

## 3. Run on Your Phone with Expo Go

```bash
cd playliststudy
npm install
npx expo start
```

Scan the QR code with the **Expo Go** app on Android.

## 4. Build an Installable Android APK with Free EAS

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build -p android --profile preview
```

When the build finishes, open the EAS link on your Android phone to download and install the `.apk`.
