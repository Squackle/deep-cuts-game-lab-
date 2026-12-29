using System;
using RightOfWay.Sim;
using UnityEngine;

namespace RightOfWay.Game
{
    /// <summary>
    /// Starts with the game: holds 60 fps and keeps the simulation on its own
    /// thread, so a slow forecast never costs a frame. For now it routes a small
    /// test network once a second and shows how long that took; the map, the
    /// lines and the save loader come next.
    /// </summary>
    public sealed class SimulationHost : MonoBehaviour
    {
        SimulationThread<Network.Input, Network> sim;
        float nextPost;
        long shownId;
        string status = "Starting…";

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Boot()
        {
            if (FindAnyObjectByType<SimulationHost>() != null) return;
            var go = new GameObject("Simulation");
            DontDestroyOnLoad(go);
            go.AddComponent<SimulationHost>();
        }

        void Awake()
        {
            QualitySettings.vSyncCount = 1;
            Application.targetFrameRate = 60;
            sim = new SimulationThread<Network.Input, Network>(i => Network.Build(i.Lines, i.Stats));
        }

        void Update()
        {
            if (Time.unscaledTime >= nextPost)
            {
                nextPost = Time.unscaledTime + 1;
                sim.Post(Network.Input.TestGrid(16));
            }
            if (sim.TryGetLatest(out var net, out var id) && id != shownId)
            {
                shownId = id;
                status = $"{net.N} stops routed in {net.Milliseconds:F0} ms on {Environment.ProcessorCount} cores";
            }
        }

        void OnGUI()
        {
            GUI.Label(new Rect(12, 12, 600, 24), $"{1f / Mathf.Max(1e-5f, Time.smoothDeltaTime):F0} fps · {status}");
        }

        void OnDestroy() => sim?.Dispose();
    }
}
