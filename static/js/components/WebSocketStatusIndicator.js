import { Component } from '/js/preact.module.js';
import { html } from '/js/utils.js';
import { WebSocketState } from '/js/consts.js';
import { getMessages } from '/js/i18n.js';

const statusNames = {
    [WebSocketState.CONNECTED]: 'connected',
    [WebSocketState.RECONNECTING]: 'reconnecting',
    [WebSocketState.DISCONNECTED]: 'disconnected',
};

export default class WebSocketStatusIndicator extends Component {
    constructor(props) {
        super(props);
        this.state = {
            status: WebSocketState.DISCONNECTED
        };

        this.statusHandlers = {
            ws_connected: () => this.setState({ status: WebSocketState.CONNECTED }),
            ws_reconnecting: () => this.setState({ status: WebSocketState.RECONNECTING }),
            ws_disconnected: () => this.setState({ status: WebSocketState.DISCONNECTED }),
        };
    }

    componentDidMount() {
        for (const [event, handler] of Object.entries(this.statusHandlers)) window.mitty.on(event, handler);
    }

    componentWillUnmount() {
        for (const [event, handler] of Object.entries(this.statusHandlers)) window.mitty.off(event, handler);
    }

    render({ onClick }, { status }) {
        const name = statusNames[status];
        const label = getMessages()['server_' + name];
        return html`<button type="button" class="ws-status" data-status=${name}
            title=${label} aria-label=${label} onClick=${onClick}></button>`;
    }
}
