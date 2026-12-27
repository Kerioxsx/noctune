package app.noctune.player;

import android.content.Context;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /** Set once a copy started by a screen move is up and running, so the old copy knows it can close. */
    static volatile boolean movedCopyAlive = false;

    static final String PREFS = "noctune_screens";
    static final String PENDING_MOVE = "pendingMove";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SecondScreenPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        hideSystemBars();
        if (getIntent() != null && getIntent().getBooleanExtra("noctune.moved", false)) {
            // this copy was started by a screen move and made it: the move is complete
            getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(PENDING_MOVE, false).apply();
            movedCopyAlive = true;
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    /** Full-screen, like a console: the status and navigation bars slide in only when swiped for. */
    private void hideSystemBars() {
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }
}
