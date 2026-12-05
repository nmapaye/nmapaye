---
title: "EmbNode: testing telemetry before connecting hardware"
seoTitle: "EmbNode Telemetry Design | Nathaniel Mapaye"
description: "Packet framing, OTA failure handling, and power accounting in a C++17 telemetry prototype, with the scope of host testing spelled out."
publishedDate: 2026-09-09
tags: [C++17, FreeRTOS, Embedded systems, Telemetry, CRC16, Testing]
---

EmbNode is my telemetry prototype for an ESP32 or STM32 environment with
FreeRTOS. Its host build isolates packet framing, power accounting, and an OTA
coordinator so those behaviors can be tested on a laptop, ahead of a board or a
network service. The current CMake configuration requests C++17.

This article describes [commit eef04e4](https://github.com/nmapaye/embnode/tree/eef04e4ee93c3284d01180d99dc9f86f6d723e0c).
The repository includes FreeRTOS task scaffolding. A finished DMA sampler,
reliable MQTT delivery, and measured battery life on a physical device are the
next stages.

## Separating sampling, aggregation, and communications

The [sampler task](https://github.com/nmapaye/embnode/blob/eef04e4ee93c3284d01180d99dc9f86f6d723e0c/src/tasks/sampler_task.cpp)
uses `vTaskDelayUntil` for periodic scheduling and produces a simulated sample.
It records timing relative to an ideal schedule and logs jitter outside a
configured budget. Integration with a DMA completion callback is the next platform
step, and measurements on hardware will show how the board performs against that
budget.

The aggregator receives samples and batches them into frames. Communications
receives frames, encodes them, tries an MQTT hook first, and falls back to an HTTP
hook. Separating those responsibilities keeps the sampler focused on sampling and
creates places to inspect timing and queue pressure.

Today the loop moves straight on after a full-queue push and after an HTTP send.
Three additions come next: a drop counter so queue saturation shows up in the
metrics, handling of the HTTP result, and a durable retry queue with delivery
acknowledgment. Together they form the explicit loss and retry policy that
unattended use calls for.

## Defining a packet independently of a C++ structure

The [packet encoder](https://github.com/nmapaye/embnode/blob/eef04e4ee93c3284d01180d99dc9f86f6d723e0c/src/telemetry/packet.cpp)
writes the outer frame field by field:

| Field | Size | Representation |
| --- | --- | --- |
| Magic | 2 bytes | `A5 5A` |
| Version | 1 byte | Version 1 |
| Type | 1 byte | Samples, metrics, or log |
| Payload length | 2 bytes | Unsigned, little-endian |
| Payload | Variable | At most 65,535 bytes |
| CRC | 2 bytes | CRC16-CCITT, stored little-endian |

The CRC covers the header and payload. Decode accepts a frame only when the magic,
version, type, length, and CRC all check out. Encoding accepts payloads that fit
in the 16-bit length field. A temporary
decoded frame is assigned to the caller's output only after validation passes.

The outer frame is portable, and its payload is opaque bytes. The current
aggregator copies the in-memory `Sample` representation into that payload.
Structure padding and byte order can differ across targets, so an explicit sample
format is the next piece for a fully portable message. CRC detects corruption;
sender authentication would come from a separate MAC or signature.

## Treating OTA completion as a state transition

The [OTA coordinator](https://github.com/nmapaye/embnode/blob/eef04e4ee93c3284d01180d99dc9f86f6d723e0c/src/ota/ota.cpp)
requires a backend with begin, write, finalize, and abort operations. The
compatibility wrapper reports failure until a backend is supplied, so an update
counts as complete only when a real platform implementation finished it.

The coordinator tells apart an update that stopped before commitment from an
image that committed after the deadline, and returns `CommittedAfterDeadline`
for the second case. The caller records the late commit and treats the new image
as installed, which matches the device's real state.
The repository tests this with controlled backend behavior and a test clock.

## Power accounting and host evidence

Power accounting includes the interval currently in progress, so time in the
active state counts from the moment it starts. Reset support and a controlled clock make the arithmetic deterministic in
tests. These calculations use modeled states and currents; a board-level current
trace is the next step to characterize radio bursts, wake costs, and battery
behavior.

The [host contracts](https://github.com/nmapaye/embnode/blob/eef04e4ee93c3284d01180d99dc9f86f6d723e0c/tests/host_tests.cpp)
exercise malformed packets, power accounting, and OTA failures. To reproduce
the host checks from that commit:

```sh
cmake -S . -B build-host -DEMBNODE_BUILD_FREERTOS_LIB=OFF -DEMBNODE_ENABLE_SANITIZERS=ON
cmake --build build-host
ctest --test-dir build-host --output-on-failure
```

On September 9, 2026, both registered host tests passed with AppleClang 21 and
AddressSanitizer/UndefinedBehaviorSanitizer enabled on macOS. The host build
covers the packet, power, and OTA logic; the FreeRTOS task implementation's
scheduling, queue ownership, hardware hooks, and network behavior get validated
on the board.

Device deployment comes after these steps: define the sample payload format,
settle how the FreeRTOS queue handles frames that own dynamic memory, count
dropped samples, implement and test the transport and OTA backends, and measure
timing and power on the target board. The host tests establish the logic, and
the board work will establish the device.
