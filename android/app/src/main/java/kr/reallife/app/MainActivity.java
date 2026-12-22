package kr.reallife.app;

import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    /**
     * 휴대폰(안드로이드) 뒤로가기 버튼 → 웹의 뒤로가기 처리기로 넘긴다.
     * 웹(BackNavigation)이 열린 모달 닫기 / 이전 탭 / "한 번 더 누르면 종료" 안내 /
     * window.RealLifeNative.exitApp() 호출을 결정한다.
     */
    private static final String HANDLE_BACK_JS =
            "window.__REAL_LIFE_HANDLE_BACK__ ? (window.__REAL_LIFE_HANDLE_BACK__(), true) : false";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge == null || bridge.getWebView() == null) {
                    finish();
                    return;
                }
                bridge.eval(HANDLE_BACK_JS, new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        if (!"true".equals(value)) {
                            // 웹이 아직 준비되지 않았으면 기본 동작으로 앱을 내린다
                            moveTaskToBack(true);
                        }
                    }
                });
            }
        });

        if (bridge != null && bridge.getWebView() != null) {
            bridge.getWebView().addJavascriptInterface(new BackBridge(), "RealLifeNative");
        }
    }

    /** 웹에서 홈 두 번 뒤로가기로 확인된 앱 종료 요청을 받는 브리지 */
    public class BackBridge {
        @JavascriptInterface
        public void exitApp() {
            runOnUiThread(() -> finishAndRemoveTask());
        }
    }
}
