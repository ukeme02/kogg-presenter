/* SPDX-License-Identifier: GPL-2.0-or-later
 * Loaded only in OBS Studio. Use OBS's Qt and browser panel, never a second
 * browser runtime. All entry points run on the OBS UI thread.
 */
#include <obs-frontend-api.h>
#include <util/config-file.h>
#include <browser-panel.hpp>
#include <QDockWidget>
#include <QEvent>
#include <QLabel>
#include <QPointer>
#include <QVBoxLayout>
#include <QTimer>
#include <cstring>
#include <memory>

namespace {
constexpr char id[] = "kogg-connect-live";
using Session = bool (*)(char *, unsigned);

class LivePanel final : public QWidget {
    std::unique_ptr<QCef> cef;
    Session session;
    QVBoxLayout *layout;
    QLabel *message;
    QCefWidget *view = nullptr;

public:
    LivePanel(QCef *browser, Session start) : cef(browser), session(start)
    {
        setMinimumSize(235, 260);
        layout = new QVBoxLayout(this);
        layout->setContentsMargins(0, 0, 0, 0);
        message = new QLabel("Opening KOGG Live…", this);
        message->setWordWrap(true);
        message->setMargin(14);
        layout->addWidget(message);
    }

    QSize sizeHint() const override { return {345, 540}; }

    void release()
    {
        if (!view)
            return;
        // Invalidate the in-memory credential before closing Chromium.
        session(nullptr, 0);
        auto *old = view;
        view = nullptr;
        layout->removeWidget(old);
        delete old;
    }

    void open()
    {
        if (view)
            return;
        char url[160] = {};
        if (session(url, sizeof(url)))
            view = cef->create_widget(this, url, nullptr);
        if (!view) {
            session(nullptr, 0);
            message->setText("Unable to open KOGG Live. Close and reopen this dock to try again.");
            message->show();
            return;
        }
        message->hide();
        layout->addWidget(view);
        view->show();
        blog(LOG_INFO, "[KOGG] KOGG Live panel opened");
    }

protected:
    void showEvent(QShowEvent *event) override
    {
        QWidget::showEvent(event);
        open();
    }

    void customEvent(QEvent *event) override
    {
        // OBS sends this only for a deliberate close. Switching tabs should
        // keep the current preview, position and unsent edits.
        if (event->type() == QEvent::User + QEvent::Close)
            QTimer::singleShot(0, this, [this] { if (!isVisible()) release(); });
        QWidget::customEvent(event);
    }
};

QPointer<LivePanel> panel;
QPointer<QDockWidget> dock;

void reveal()
{
    if (dock) {
        dock->show();
        dock->raise();
    }
}

void frontend(obs_frontend_event event, void *)
{
    if (event == OBS_FRONTEND_EVENT_EXIT) {
        obs_frontend_remove_event_callback(frontend, nullptr);
        if (panel) {
            panel->release();
            obs_frontend_remove_dock(id);
        }
        dock.clear();
        panel.clear();
        return;
    }
    if (event != OBS_FRONTEND_EVENT_FINISHED_LOADING || !dock)
        return;

    // OBS has now restored the workspace. Offer the panel just once. Avoid
    // covering another dock or opening a second controller on upgrades.
    auto *config = obs_frontend_get_user_config();
    if (!config || config_get_bool(config, "KOGGConnect", "LiveIntroduced"))
        return;
    config_set_bool(config, "KOGGConnect", "LiveIntroduced", true);
    const char *custom = config_get_string(config, "BasicWindow", "ExtraBrowserDocks");
    if ((custom && std::strstr(custom, "127.0.0.1:8767/dock.html")) ||
        obs_frontend_streaming_active() || obs_frontend_recording_active() ||
        !dock->isFloating() || dock->isVisible())
        return;
    dock->resize(345, 540);
    reveal();
}
} // namespace

extern "C" __declspec(dllexport) bool kogg_live_register(Session session)
{
    if (panel || !session || !obs_frontend_get_main_window()) {
        blog(LOG_WARNING, "[KOGG] OBS frontend unavailable or dock already loaded");
        return false;
    }
    int version = obs_browser_qcef_version();
    if (version != 3) {
        blog(LOG_WARNING, "[KOGG] Unsupported OBS browser panel version %d", version);
        return false;
    }
    auto *browser = obs_browser_init_panel();
    if (!browser) {
        blog(LOG_WARNING, "[KOGG] Unable to initialize OBS browser panel");
        return false;
    }
    auto *widget = new LivePanel(browser, session);
    if (!obs_frontend_add_dock_by_id(id, "KOGG Live", widget)) {
        blog(LOG_WARNING, "[KOGG] OBS rejected the KOGG Live dock ID");
        delete widget;
        return false;
    }
    dock = qobject_cast<QDockWidget *>(widget->parentWidget());
    if (!dock) {
        blog(LOG_WARNING, "[KOGG] OBS did not return a dock widget");
        obs_frontend_remove_dock(id);
        return false;
    }
    panel = widget;
    obs_frontend_add_event_callback(frontend, nullptr);
    blog(LOG_INFO, "[KOGG] Registered Docks > KOGG Live");
    return true;
}

extern "C" __declspec(dllexport) void kogg_live_show()
{
    reveal();
}

extern "C" __declspec(dllexport) void kogg_live_refresh()
{
    if (panel) {
        panel->release();
        if (panel && panel->isVisible())
            panel->open();
    }
}
