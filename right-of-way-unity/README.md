# Right of Way (Unity)

The Steam version of Right of Way. The simulation is plain C# with no Unity
in it, so it runs and is tested anywhere, and every rule is checked against
the web game on the same save.

| Folder | What |
|---|---|
| `RightOfWay.Sim/` | The simulation (also a Unity package) |
| `RightOfWay.Sim.Tests/` | Tests, including parity with the web game |
| `fixtures/` | Inputs and the web game's outputs (`tools/export-fixtures.mjs`) |
| `unity/` | The Unity 6.3 LTS project |

```
dotnet test RightOfWay.sln
```

Refresh the fixtures after a web game change:

```
node tools/export-fixtures.mjs ../deep-cuts-game-lab-
node tools/export-forecast.mjs ../deep-cuts-game-lab-
```

The forecast test also runs on the full 8 MB `commutes.bin` when the Lab
checkout is there (`ROW_LAB`, or a `deep-cuts-game-lab-` folder beside this one).

First-time setup: [SETUP.md](SETUP.md). What's ported: [PORTING.md](PORTING.md).

## Rules the code keeps

- **60 fps.** The frame never waits on the simulation: it runs on its own
  thread (`SimulationThread`), newest request wins, and routing spreads over
  every core (`Network.Build`).
- **Same numbers as the web game.** JavaScript rounding and `Math.hypot` are
  copied exactly (`JsMath`), so travel times match bit for bit.
- **Same result on any machine.** Parallel work never shares a write, so one
  core and sixteen give identical results (tested).
- **No UnityEngine in the simulation.** Flat arrays in the hot loops, ready to
  move to Burst jobs where the profiler says so.
