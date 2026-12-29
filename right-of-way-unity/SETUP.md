# Setup (about 30 minutes)

## 1. Unity on your computer

1. Install [Unity Hub](https://unity.com/download) and sign in with your own Unity account.
2. Hub → Installs → Install Editor → **Unity 6000.3.31f1** (6.3 LTS). Add
   **Windows**, **Mac** and **Linux Build Support**.
3. Clone this repo, then once: `git lfs install`.
4. Hub → Projects → Add → pick the `unity` folder. The first open takes a
   few minutes and writes new files under `unity/ProjectSettings` and
   `.meta` files: commit them.
5. Press Play. The top left shows fps and how long a test network took to route.

## 2. Builds on GitHub (GameCI)

The Unity build workflow skips until these exist.

1. Make a **second Unity account** just for builds (a new email). Your own
   account keeps its seats for your computers.
2. In Unity Hub, sign out, sign in with the build account, then
   Preferences → Licenses → Add → **Get a free personal license**.
3. Copy the licence file it made:
   - Windows: `C:\ProgramData\Unity\Unity_lic.ulf`
   - Mac: `/Library/Application Support/Unity/Unity_lic.ulf`
   - Linux: `~/.local/share/unity3d/Unity/Unity_lic.ulf`
4. GitHub → this repo → Settings → Secrets and variables → Actions → New
   repository secret, three times:
   - `UNITY_LICENSE`: the whole licence file's text
   - `UNITY_EMAIL`: the build account's email
   - `UNITY_PASSWORD`: the build account's password
5. Back in Unity Hub, **sign out** of the build account (don't return the
   licence) and sign in with your own again.
6. Actions → Unity build → Run workflow. Windows and Linux builds appear as
   downloads on the run.

Never commit the `.ulf` file; `.gitignore` blocks it.

## 3. Without Unity

```
dotnet test RightOfWay.sln
```

needs only the [.NET 8 SDK](https://dotnet.microsoft.com/download).
