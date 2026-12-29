package io.github.revelationnow.florendar;

import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.CommonStatusCodes;
import com.google.android.gms.common.api.Scope;
import java.util.List;

/**
 * Asks Google Play services for access to the planner's own hidden Drive folder.
 * The app is recognised by its package name and signing key, so there is no client ID or secret here.
 */
@CapacitorPlugin(name = "GoogleAuth")
public class GoogleAuthPlugin extends Plugin {

    private static final String SCOPE = "https://www.googleapis.com/auth/drive.appdata";

    private ActivityResultLauncher<IntentSenderRequest> launcher;
    private PluginCall waiting;

    @Override
    public void load() {
        launcher = getBridge().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), this::answered);
    }

    /** With interactive false this never shows anything, and rejects with ASK when it would have to. */
    @PluginMethod
    public void authorize(PluginCall call) {
        boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", false));
        AuthorizationRequest.Builder request = AuthorizationRequest.builder().setRequestedScopes(List.of(new Scope(SCOPE)));
        if (interactive && Boolean.TRUE.equals(call.getBoolean("choose", false))) {
            request.setPrompt(AuthorizationRequest.Prompt.SELECT_ACCOUNT);
        }
        Identity.getAuthorizationClient(getActivity())
            .authorize(request.build())
            .addOnSuccessListener(result -> {
                if (!result.hasResolution()) {
                    finish(call, result);
                } else if (!interactive || result.getPendingIntent() == null) {
                    call.reject("Google needs you to connect again.", "ASK");
                } else {
                    if (waiting != null) waiting.reject("Replaced by a newer request.", "CLOSED");
                    waiting = call;
                    launcher.launch(new IntentSenderRequest.Builder(result.getPendingIntent().getIntentSender()).build());
                }
            })
            .addOnFailureListener(e -> fail(call, e));
    }

    /** Removes a token Google has refused, so the next request gets a new one. */
    @PluginMethod
    public void forget(PluginCall call) {
        String token = call.getString("token");
        if (token == null) {
            call.resolve();
            return;
        }
        Identity.getAuthorizationClient(getActivity())
            .clearToken(ClearTokenRequest.builder().setToken(token).build())
            .addOnCompleteListener(done -> call.resolve());
    }

    private void answered(ActivityResult answer) {
        PluginCall call = waiting;
        waiting = null;
        if (call == null) return;
        if (answer.getData() == null) {
            call.reject("Closed before finishing.", "CLOSED");
            return;
        }
        try {
            finish(call, Identity.getAuthorizationClient(getActivity()).getAuthorizationResultFromIntent(answer.getData()));
        } catch (ApiException e) {
            fail(call, e);
        }
    }

    private void finish(PluginCall call, AuthorizationResult result) {
        String token = result.getAccessToken();
        if (token == null || !result.getGrantedScopes().contains(SCOPE)) {
            call.reject("Google Drive access was not allowed.", "FAILED");
            return;
        }
        JSObject out = new JSObject();
        out.put("token", token);
        call.resolve(out);
    }

    private void fail(PluginCall call, Exception e) {
        int code = e instanceof ApiException ? ((ApiException) e).getStatusCode() : CommonStatusCodes.ERROR;
        if (code == CommonStatusCodes.CANCELED) {
            call.reject("Closed before finishing.", "CLOSED");
        } else if (code == CommonStatusCodes.NETWORK_ERROR || code == CommonStatusCodes.TIMEOUT) {
            call.reject("Google couldn't be reached.", "NETWORK");
        } else if (code == CommonStatusCodes.DEVELOPER_ERROR) {
            call.reject("Google doesn't recognise this app yet. Its registration is missing or doesn't match.", "SETUP");
        } else {
            call.reject("Google sign-in didn't work (code " + code + ").", "FAILED");
        }
    }
}
