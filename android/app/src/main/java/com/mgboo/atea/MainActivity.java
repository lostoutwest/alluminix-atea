package com.mgboo.atea;

import com.getcapacitor.BridgeActivity;
import android.os.Bundle;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(BluetoothAudioPlugin.class);
        registerPlugin(AteaVoicePlugin.class);
        super.onCreate(savedInstanceState);
    }
}

