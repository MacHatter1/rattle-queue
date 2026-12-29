# Reproduce the native build

Use a trusted x86-64 Linux environment with AVX2, GCC and Bazel 9.3.1. Bazelisk reads the checked-in `.bazelversion`. Allow 16 GiB of memory and network access for a fresh build with a prebuilt compiler. The first run checks the logic and standard library. Keep the proof cache private.

The source revision is [anthropics/rattle at 3237c14](https://github.com/anthropics/rattle/tree/3237c1496bb7566637d2bacf51c67d8c984d4e56). To build the compiler yourself follow [the bootstrap guide](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/README.md#building-from-source), then set `RATTLE_HOME` to the checkout containing `rattle/`.

The recorded checks used a prebuilt compiler from the unofficial [community toolchain 0.1.0](https://github.com/rattle-tools/rattle-toolchain/releases/tag/v0.1.0). That compiler binary matches a source build of [anthropics/rattle at 3237c14](https://github.com/anthropics/rattle/tree/3237c1496bb7566637d2bacf51c67d8c984d4e56). Independent bootstraps of that commit report SHA-256 `f33002fbf311d44a0c1d4df229dbcbed5bdb06e401a992fb12f615fdc35747e0` for `rattle/build/rattle` in [anthropics/rattle#13](https://github.com/anthropics/rattle/issues/13). CI checks this hash of the compiler binary itself. After a source build, run `sha256sum rattle/build/rattle` in the checkout and compare it with the same value.

If you trust that distribution, these commands pin the archive, check its file manifest and check the compiler binary.

```sh
set -eu
tools=$(mktemp -d)
archive=rattle-0.1.0-linux-x86_64.tar.gz
(
  cd "$tools"
  curl -fL "https://github.com/rattle-tools/rattle-toolchain/releases/download/v0.1.0/$archive" -o "$archive"
  echo "94dc2f19f27feeee0e90350d67dbfc0f532b18d9d28e5c50a3641145bb983963  $archive" | sha256sum -c -
  tar -xzf "$archive"
  cd rattle-0.1.0-linux-x86_64
  sha256sum --quiet -c SHA256SUMS
  echo "f33002fbf311d44a0c1d4df229dbcbed5bdb06e401a992fb12f615fdc35747e0  rattle/build/rattle" | sha256sum -c -
)
export RATTLE_HOME="$tools/rattle-0.1.0-linux-x86_64"
```

Return to the [external consumer instructions](core.md#run-the-external-consumer) or the [simulator setup](simulator.md#build-the-native-driver). The override `--override_module="rattle=$RATTLE_HOME/rattle"` points to the Rattle Bazel module containing `MODULE.bazel`. Use this override on each Bazel command unless you already supply it through your Bazel configuration.

## Limits

Rattle and AnTT are research previews. The checks depend on the compiler, proof checker and libraries described in the [upstream threat model](https://github.com/anthropics/rattle/blob/3237c1496bb7566637d2bacf51c67d8c984d4e56/rattle/docs/THREAT_MODEL.md). The archive checksum identifies the downloaded tarball. The compiler binary hash matches a source build of anthropics/rattle at 3237c14. A successful build cannot guarantee adequate stack or heap. Keep proofs enabled and review the actual contracts for properties your application depends on.
