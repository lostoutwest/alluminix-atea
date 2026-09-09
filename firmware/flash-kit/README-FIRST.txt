ALLUMINIX HOME SHOW DEMO
XIAO ESP32-C6 + IBT-2 / BTS7960

FLASH FIRST — 24 V DISCONNECTED
1. Unplug the 24 V motor power supply.
2. Connect only the XIAO to the laptop by USB.
3. Right-click FLASH-XIAO-C6-BTS7960.ps1 and choose Run with PowerShell.
4. Select the XIAO COM port.
5. Wait for FLASH COMPLETE.
6. Check the serial monitor at 115200 before adding motor power.

BTS7960 LOGIC HEADER
XIAO 3V3       -> VCC
XIAO GND       -> GND
XIAO D8/GPIO19 -> RPWM
XIAO D9/GPIO20 -> LPWM
XIAO D10/GPIO18 -> BOTH R_EN and L_EN
R_IS and L_IS are not connected.

POWER / MOTOR SCREW TERMINALS
24 V positive -> B+ through a correctly sized fuse
24 V negative -> B-
Actuator wires -> M+ and M-
B-, BTS7960 logic GND and XIAO GND must share common ground.

LIGHTING
D5/GPIO23 -> PWM module 1 signal
D6/GPIO16 -> PWM module 2 signal

WALL CONTROLS
D3/GPIO21 -> momentary OPEN switch to GND
D4/GPIO22 -> momentary CLOSE switch to GND
D1/GPIO1  -> maintained LIGHT switch to GND

FIRST POWERED TEST
Keep the actuator mechanically unloaded if possible. Use a fuse and keep the
24 V disconnect within reach. Test STOP first, then use a very short OPEN press.
If direction is reversed, disconnect 24 V and swap M+ and M-.

The firmware forces RPWM, LPWM and both enable inputs inactive at boot, STOP,
timeout and before every direction reversal.
