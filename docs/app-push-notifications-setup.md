# App notifications: setup and testing

The code is in the project. These steps connect it to Apple and Google. You do the sign-ins, and you paste every key yourself. **Never put a key in chat, email or this project.**

## First: connect the sender to the database

Found on November 28: the notification sender refuses the database's requests, so **nothing can be delivered until this is done**. The database proves who it is with a secret, and the sender needs the same one.

1. Supabase dashboard → **SQL Editor**. Run this line. It shows the secret on your screen:

   ```sql
   select decrypted_secret from vault.decrypted_secrets where name='push_trigger_secret';
   ```

2. Copy the value (64 characters). Don't screenshot it or paste it anywhere else.
3. **Edge Functions → Secrets** → add `PUSH_TRIGGER_SECRET` with that value. If it's already there, replace it.
4. Tell Claude "connected". Claude sends a check to a made-up member, so nothing reaches anyone, and confirms the sender accepts it.

## Order

1. Publish the code and the database change (say "push it").
2. Do the Apple steps, then build the iPhone app (version 1.0.4).
3. Test on your iPhone with TestFlight.
4. Do the Google steps, then build and test Android (version 1.0.4).
5. Update the store privacy answers and submit.

Android can come after the iPhone. Until Google's file is added, the Android app simply doesn't show notifications.

## Apple (iPhone)

At developer.apple.com, open **Certificates, Identifiers & Profiles**.

1. **Turn push on for the app.** Identifiers → `com.credabilia.app` → tick **Push Notifications** → Save.
2. **Make the push key.** Keys → **+** → name it "Credabilia push" → tick **Apple Push Notifications service (APNs)**. If it asks, choose **Sandbox & Production** and **Team Scoped**. Register, then **Download** the `.p8` file. Apple lets you download it **only once**. Note the **Key ID** shown there and your **Team ID** (under Membership details).
3. **Recreate the signing profile.** Turning push on makes the old one out of date. Profiles → `credabilia_app_store` → Edit → Save → Download.
4. **Give Codemagic the new profile.** Codemagic → Teams → Code signing identities → iOS provisioning profiles. Remove the old `credabilia_app_store`, then add the new one with the same name.

## Where the keys go

Supabase dashboard → your project → **Edge Functions → Secrets**. Add these:

| Name | What to paste |
| --- | --- |
| `APNS_KEY_P8` | The whole text inside the `.p8` file, including the BEGIN and END lines |
| `APNS_KEY_ID` | The 10-character Key ID |
| `APNS_TEAM_ID` | Your 10-character Team ID |
| `FCM_SERVICE_ACCOUNT` | (Android, later) the whole text of the Firebase service account `.json` file |

## Google (Android)

At console.firebase.google.com. Cloud Messaging is free.

1. Create a project named "Credabilia". Google Analytics is not needed, so leave it off.
2. Add an **Android** app with the package name `com.credabilia.app`.
3. Download **google-services.json**. This file goes into the project at `android/app/google-services.json`. It identifies the app and is not the secret key. Tell Claude where you saved it.
4. Project settings → **Service accounts** → **Generate new private key**. This `.json` **is secret**. Paste its contents into `FCM_SERVICE_ACCOUNT` above, then delete the downloaded file.

## Store privacy answers

- **App Store Connect → App Privacy:** add **Device ID**. Purpose: App Functionality. Linked to the user: yes. Used for tracking: no.
- **Google Play → Data safety:** add **Device or other IDs**. Collected, for app functionality.

## Testing

1. Install the new build (TestFlight on iPhone).
2. Sign in, open **Messages**, and tap **Turn on notifications**, then **Allow**. The same switch is under Profile and settings → Settings.
3. Lock the phone and ask Claude to **send the test**, saying which account you used. The server's reply shows `sent`, `removed`, `failed` and a short reason for anything that failed.
4. Tap the notification. It should open Credabilia.
5. Then try a real one: send a message from your other account, and tap it. It should open that conversation.
6. Sign out and send again. Nothing should arrive.

| Reason shown | Meaning |
| --- | --- |
| `ios not connected yet` | The three Apple secrets aren't all set |
| `ios 403 InvalidProviderToken` | The key, Key ID or Team ID doesn't match |
| `ios 400 DeviceTokenNotForTopic` | The build's app ID differs from `com.credabilia.app` |
| `android not connected yet` | `FCM_SERVICE_ACCOUNT` isn't set |
| `android 403 PERMISSION_DENIED` | The service account is from a different Firebase project, or messaging isn't enabled |

## What sends a notification

New messages, purchase requests and their answers, **item sold**, **item shipped**, **item delivered**, bids and auction results, refunds, support replies and payout setup reminders. The last three order alerts are new.
