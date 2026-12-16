#pragma once

// Selected hardware: ATEA C6 Nano. Do not reuse the other project firmware.
#if defined(ARDUINO_ARCH_ESP32) && !defined(CONFIG_IDF_TARGET_ESP32C6)
#error "ATEA C6 Nano: incorrect chip target selected"
#endif
