import React, { startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { ChatHistory } from '@/gui/chat/ChatHistory';
import { List, ListItem } from '@/gui/component/List';
import { SelectRevision } from '@/gui/component/SelectRevision';
import { LobbyForm } from '@/gui/screen/mainMenu/lobby/component/LobbyForm';
import { LanRecentPlayRecord } from '@/gui/screen/mainMenu/lan/LanRecentPlay';
import { RECIPIENT_ALL } from '@/network/gservConfig';
import { LanError } from '@/network/lan/LanError';
import { LanMeshNotice, LanMeshSession, LanMeshSnapshot } from '@/network/lan/LanMeshSession';
import { LanRoomSession, LanRoomSnapshot } from '@/network/lan/LanRoomSession';
import { FingerprintPart, OnlineErrorCode, RoomState } from '@/network/online/protocol';
import { PregameController } from '@/gui/screen/mainMenu/lobby/PregameController';
import { createRoomFormProps } from '@/gui/screen/mainMenu/lobby/roomForm';
import { QrCodeCard } from '@/gui/screen/mainMenu/lan/component/QrCodeCard';
import { QrScannerPanel } from '@/gui/screen/mainMenu/lan/component/QrScannerPanel';
import { copyText } from '@/platform/copyText';

interface Strings {
    get(key: string, ...args: any[]): string;
}

interface UiChatMessage {
    from?: string;
    to?: {
        type: number;
        name: string;
    };
    text: string;
    time?: Date;
}

interface LanSetupProps {
    strings: Strings;
    meshSession: LanMeshSession;
    roomSession: LanRoomSession;
    chatHistory: ChatHistory;
    pregameController: PregameController;
    resetNonce?: number;
    inviteNonce?: number;
    joinNonce?: number;
    recentSessions: LanRecentPlayRecord[];
    onCommitName?: (name: string) => void;
}

const MAX_MESSAGES = 180;
function trimMessages(messages: UiChatMessage[]): UiChatMessage[] {
    if (messages.length <= MAX_MESSAGES) {
        return messages;
    }
    return messages.slice(messages.length - MAX_MESSAGES);
}

type Tone = 'good' | 'warn' | 'bad';

function createSystemMessage(text: string): UiChatMessage {
    return { text };
}

function createChatMessage(from: string, text: string, timestamp: number): UiChatMessage {
    return {
        from,
        to: {
            type: 0,
            name: RECIPIENT_ALL,
        },
        text,
        time: new Date(timestamp),
    };
}

function createInitialMessages(): UiChatMessage[] {
    return [];
}

function describeRoomTone({ mesh, room, obstacles }: LanRoomSnapshot): Tone {
    if (!room) {
        return mesh.isInRoom ? 'warn' : 'bad';
    }
    return obstacles.length ? 'warn' : 'good';
}

function describeCompactRoomState(strings: Strings, { room, obstacles }: LanRoomSnapshot): string {
    if (!room) {
        return strings.get('TS:LanWaitHost');
    }
    return strings.get(obstacles.length ? `TS:NetStart:${obstacles[0]}` : 'TS:LanLinked');
}

function describeCustomMapTransfer(strings: Strings, room: RoomState | undefined): { text: string; tone: Tone } | undefined {
    if (!room || room.options.mapOfficial) {
        return undefined;
    }
    const present = room.members.filter((member) => member.hasMap).length;
    return present === room.members.length
        ? { text: strings.get('TS:LanMapDone'), tone: 'good' }
        : { text: strings.get('TS:LanMapProgress', present, room.members.length), tone: 'warn' };
}

function describeDifferences(strings: Strings, parts: FingerprintPart[]): string {
    return parts.map((part) => strings.get(`TS:NetPart:${part}`)).join(strings.get('TS:ListSeparator'));
}

function describeError(strings: Strings, error: unknown): string {
    return error instanceof LanError ? strings.get(`TS:LanError:${error.code}`) : (error as Error).message;
}

function formatRecentTimestamp(timestamp: number): string {
    const date = new Date(timestamp);
    const month = `${date.getMonth() + 1}`.padStart(2, '0');
    const day = `${date.getDate()}`.padStart(2, '0');
    const hours = `${date.getHours()}`.padStart(2, '0');
    const minutes = `${date.getMinutes()}`.padStart(2, '0');
    return `${month}/${day} ${hours}:${minutes}`;
}

function describeRecentRole(strings: Strings, role: LanRecentPlayRecord['role']): string {
    return strings.get(role === 'host' ? 'TS:LanHost' : 'TS:LanMember');
}

function formatMemberSummary(strings: Strings, record: LanRecentPlayRecord): string {
    const playerCount = strings.get('TS:LanPlayers', record.memberCount);
    if (!record.memberNames.length) {
        return playerCount;
    }
    const visibleMembers = record.memberNames.slice(0, 3).join(strings.get('TS:ListSeparator'));
    const memberText = record.memberNames.length > 3 ? strings.get('TS:LanAndOthers', visibleMembers) : visibleMembers;
    return `${memberText} · ${playerCount}`;
}

export const LanSetup: React.FC<LanSetupProps> = ({
    strings,
    meshSession,
    roomSession,
    chatHistory,
    pregameController,
    resetNonce = 0,
    inviteNonce = 0,
    joinNonce = 0,
    recentSessions,
    onCommitName,
}) => {
    const [meshSnapshot, setMeshSnapshot] = useState<LanMeshSnapshot>(meshSession.getSnapshot());
    const [roomSnapshot, setRoomSnapshot] = useState<LanRoomSnapshot>(roomSession.getSnapshot());
    const [refusals, setRefusals] = useState(0);
    const [messages, setMessages] = useState<UiChatMessage[]>(() => {
        const existingMessages = chatHistory.getAll() as UiChatMessage[];
        if (existingMessages.length > 0) {
            return existingMessages;
        }
        const initialMessages = createInitialMessages();
        initialMessages.forEach((message) => chatHistory.addChatMessage(message));
        return initialMessages;
    });
    const [nameInput, setNameInput] = useState(meshSession.getSnapshot().self.name);
    const [manualPayloadText, setManualPayloadText] = useState('');
    const [manualResponsePayloadText, setManualResponsePayloadText] = useState('');
    const [busy, setBusy] = useState(false);
    const [clipboardHint, setClipboardHint] = useState<string>();
    const [importError, setImportError] = useState<string>();
    const [joinDialogOpen, setJoinDialogOpen] = useState(false);
    const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
    const [showAdvancedJoin, setShowAdvancedJoin] = useState(false);
    const [showAdvancedInvite, setShowAdvancedInvite] = useState(false);
    const lastResetNonceRef = useRef(resetNonce);
    const lastInviteNonceRef = useRef(inviteNonce);
    const lastJoinNonceRef = useRef(joinNonce);

    const supported = typeof RTCPeerConnection !== 'undefined';

    const appendMessage = (message: UiChatMessage) => {
        chatHistory.addChatMessage(message);
        startTransition(() => {
            setMessages((current) => trimMessages([...current, message]));
        });
    };

    const replaceMessages = (nextMessages: UiChatMessage[]) => {
        chatHistory.reset();
        nextMessages.forEach((message) => chatHistory.addChatMessage(message));
        startTransition(() => {
            setMessages(nextMessages);
        });
    };

    const appendSystemMessage = (text: string) => {
        appendMessage(createSystemMessage(text));
    };

    useEffect(() => {
        const handleMeshSnapshot = (nextSnapshot: LanMeshSnapshot) => {
            setMeshSnapshot(nextSnapshot);
            setNameInput((current) => (current === meshSnapshot.self.name ? nextSnapshot.self.name : current));
        };
        const handleRoomSnapshot = (nextSnapshot: LanRoomSnapshot) => {
            setRoomSnapshot(nextSnapshot);
        };
        const handleNotice = (notice: LanMeshNotice) => {
            appendSystemMessage(strings.get(`TS:LanNotice:${notice.kind}`, ...('name' in notice ? [notice.name] : [])));
        };
        const handleRoomError = (code: OnlineErrorCode) => {
            setRefusals((count) => count + 1);
            appendSystemMessage(strings.get(`TS:NetError:${code}`));
        };
        const handleChat = (entry: { from: { name: string }; text: string; timestamp: number }) => {
            appendMessage(createChatMessage(entry.from.name, entry.text, entry.timestamp));
        };

        meshSession.onSnapshotChange.subscribe(handleMeshSnapshot);
        roomSession.onSnapshotChange.subscribe(handleRoomSnapshot);
        meshSession.onNotice.subscribe(handleNotice);
        roomSession.onError.subscribe(handleRoomError);
        meshSession.onChat.subscribe(handleChat);

        return () => {
            meshSession.onSnapshotChange.unsubscribe(handleMeshSnapshot);
            roomSession.onSnapshotChange.unsubscribe(handleRoomSnapshot);
            meshSession.onNotice.unsubscribe(handleNotice);
            roomSession.onError.unsubscribe(handleRoomError);
            meshSession.onChat.unsubscribe(handleChat);
        };
    }, [chatHistory, meshSession, roomSession, meshSnapshot.self.name]);

    useEffect(() => {
        if (lastResetNonceRef.current === resetNonce) {
            return;
        }
        lastResetNonceRef.current = resetNonce;
        setManualPayloadText('');
        setManualResponsePayloadText('');
        setClipboardHint(undefined);
        setJoinDialogOpen(false);
        setInviteDialogOpen(false);
        setShowAdvancedJoin(false);
        setShowAdvancedInvite(false);
        const nextSnapshot = meshSession.getSnapshot();
        setMeshSnapshot(nextSnapshot);
        setRoomSnapshot(roomSession.getSnapshot());
        setNameInput(nextSnapshot.self.name);
        replaceMessages(createInitialMessages());
    }, [meshSession, resetNonce, roomSession]);

    useEffect(() => {
        if (lastInviteNonceRef.current === inviteNonce) {
            return;
        }
        lastInviteNonceRef.current = inviteNonce;
        setInviteDialogOpen(true);
    }, [inviteNonce]);

    useEffect(() => {
        if (lastJoinNonceRef.current === joinNonce) {
            return;
        }
        lastJoinNonceRef.current = joinNonce;
        setJoinDialogOpen(true);
    }, [joinNonce]);

    useEffect(() => {
        if (inviteDialogOpen && meshSnapshot.isInRoom) {
            void handleCreateInvite();
        }
    }, [inviteDialogOpen, meshSnapshot.isInRoom]);

    useEffect(() => {
        if (!inviteDialogOpen || roomSnapshot.canInvite) {
            return;
        }
        setInviteDialogOpen(false);
        setShowAdvancedInvite(false);
        setClipboardHint(undefined);
    }, [inviteDialogOpen, roomSnapshot.canInvite]);

    useEffect(() => {
        if (roomSnapshot.room && joinDialogOpen) {
            setJoinDialogOpen(false);
            setShowAdvancedJoin(false);
        }
    }, [joinDialogOpen, roomSnapshot.room]);

    useEffect(() => {
        const debugRoot = ((window as any).__ra2debug ??= {});
        debugRoot.lan = {
            meshSnapshot,
            roomSnapshot,
        };
    }, [meshSnapshot, roomSnapshot]);

    const commitName = () => {
        meshSession.updateSelfName(nameInput);
        const nextSelf = meshSession.getSnapshot().self;
        setMeshSnapshot(meshSession.getSnapshot());
        setNameInput(nextSelf.name);
        onCommitName?.(nextSelf.name);
    };

    const handleCreateInvite = async () => {
        if (!supported) {
            appendSystemMessage(strings.get('TS:LanUnsupportedDesc'));
            return;
        }
        if (!roomSession.getSnapshot().canInvite) {
            appendSystemMessage(strings.get('TS:LanNoSlot'));
            return;
        }
        setBusy(true);
        try {
            commitName();
            await meshSession.createRoomInvite();
            setMeshSnapshot(meshSession.getSnapshot());
            setClipboardHint(undefined);
        }
        catch (error) {
            appendSystemMessage(describeError(strings, error));
        }
        finally {
            setBusy(false);
        }
    };

    const handleImportPayload = async (payloadText?: string) => {
        if (!supported) {
            appendSystemMessage(strings.get('TS:LanUnsupportedDesc'));
            return;
        }
        const nextPayload = (payloadText ?? manualPayloadText).trim();
        if (!nextPayload) {
            appendSystemMessage(strings.get('TS:LanNeedCode'));
            return;
        }
        setBusy(true);
        setImportError(undefined);
        try {
            commitName();
            await meshSession.importPayload(nextPayload);
            setMeshSnapshot(meshSession.getSnapshot());
            setManualPayloadText(nextPayload);
            setClipboardHint(undefined);
        }
        catch (error) {
            const text = describeError(strings, error);
            setImportError(text);
            throw new Error(text);
        }
        finally {
            setBusy(false);
        }
    };

    const handleCopyPayload = async () => {
        if (!meshSnapshot.activeQrPayloadText) {
            appendSystemMessage(strings.get('TS:LanNothingToCopy'));
            return;
        }
        try {
            await copyText(meshSnapshot.activeQrPayloadText);
            setClipboardHint(strings.get('TS:LanCopied'));
            appendSystemMessage(strings.get('TS:LanCopied'));
        }
        catch {
            setClipboardHint(strings.get('TS:LanCopyFailed'));
            appendSystemMessage(strings.get('TS:LanCopyFailed'));
        }
    };

    const handlePastePayload = async () => {
        try {
            const text = await navigator.clipboard.readText();
            setManualPayloadText(text);
            appendSystemMessage(strings.get('TS:LanPasted'));
        }
        catch {
            appendSystemMessage(strings.get('TS:LanPasteFailed'));
        }
    };

    const handleSendMessage = ({ value }: { value: string }) => {
        try {
            meshSession.sendChat(value);
        }
        catch (error) {
            appendSystemMessage(describeError(strings, error));
        }
    };

    const submitChatMessage = (message: any) => {
        const value = typeof message === 'string' ? message : message?.value;
        if (typeof value === 'string' && value.trim()) {
            handleSendMessage({ value });
        }
    };

    const { room, member: selfMember } = roomSnapshot;
    const waitingMode = Boolean(room) || meshSnapshot.isInRoom;
    const customMapTransfer = describeCustomMapTransfer(strings, room);
    const strangers = room?.members.filter((member) => member.differences.length) ?? [];
    // Only maps of players travel over the line, for the others nobody has to wait.
    const withoutMap = room?.options.mapOfficial ? room.members.filter((member) => member.hasMap === false) : [];
    const latestRecentSession = recentSessions[0];
    const hasReplyCode = meshSnapshot.activeQrPayloadKind === 'join-response';
    const waitingStatusStrip = waitingMode ? (
        <div className="lan-room-status-strip">
            <div className="lan-status-chip">
                {strings.get('TS:LanRoomId')} <strong>{meshSnapshot.roomId ?? '--'}</strong>
            </div>
            <div className="lan-status-chip">
                {strings.get('TS:LanMembers')} <strong data-lan-stat="members">{room?.members.length ?? meshSnapshot.members.length}</strong>
                <span className="lan-status-divider">/</span>
                {strings.get('TS:LanLinks')} <strong data-lan-stat="direct-peers">{meshSnapshot.directPeerCount}</strong>
            </div>
            <div className={`lan-status-chip tone-${describeRoomTone(roomSnapshot)}`}>
                {describeCompactRoomState(strings, roomSnapshot)}
            </div>
            {selfMember ? (
                <div className={`lan-status-chip tone-${selfMember.ready ? 'good' : 'warn'}`}>
                    {strings.get(roomSnapshot.isHost ? 'TS:LanYouHost' : selfMember.ready ? 'TS:LanIsReady' : 'TS:LanNotReady')}
                </div>
            ) : null}
            {strangers.map((member) => (
                <div className="lan-status-chip tone-bad" key={member.id}>
                    {strings.get('TS:NetDiffers', member.name, describeDifferences(strings, member.differences))}
                </div>
            ))}
            {customMapTransfer ? (
                <div className={`lan-status-chip tone-${customMapTransfer.tone}`}>
                    {customMapTransfer.text}
                </div>
            ) : null}
            {withoutMap.map((member) => (
                <div className="lan-status-chip tone-bad" key={`map-${member.id}`}>
                    {strings.get('TS:OnlineMapMissing', member.name)}
                </div>
            ))}
        </div>
    ) : null;

    const formProps = useMemo(() => room && createRoomFormProps(pregameController, {
        strings,
        room,
        memberId: meshSnapshot.self.id,
        send: (wish) => roomSession.send(wish),
        messages,
        channels: [RECIPIENT_ALL],
        chatHistory,
        onSendMessage: submitChatMessage,
    }), [chatHistory, meshSnapshot.self.id, messages, pregameController, room, roomSession]);

    return (
        <div className="lobby-form lan-setup-form lan-room-form" data-lan-view={waitingMode ? 'waiting' : 'entry'}>
            {!supported ? (
                <div className="lan-panel lan-unsupported-panel">
                    <div className="lan-panel-header">
                        <h3>{strings.get('TS:LanUnsupported')}</h3>
                    </div>
                    <p>{strings.get('TS:LanUnsupportedDesc')}</p>
                </div>
            ) : !waitingMode ? (
                <div className="lan-entry-layout">
                    <div className="lan-panel lan-entry-panel lan-entry-profile-panel">
                        <div className="lan-panel-header">
                            <h3>{strings.get('TS:LanProfile')}</h3>
                        </div>
                        <div className="lan-entry-profile-grid">
                            <div className="lan-entry-profile-editor">
                                <label className="lan-input-label" htmlFor="lan-self-name">
                                    {strings.get('TS:LanPlayerName')}
                                </label>
                                <input
                                    id="lan-self-name"
                                    type="text"
                                    className="lan-text-input"
                                    maxLength={24}
                                    value={nameInput}
                                    data-lan-input="self-name"
                                    onChange={(event) => setNameInput(event.target.value)}
                                    onBlur={commitName}
                                    onKeyDown={(event) => {
                                        if (event.key === 'Enter') {
                                            commitName();
                                        }
                                    }}
                                />
                                <div className="lan-entry-field-hint">
                                    {strings.get('TS:LanPlayerNameHint')}
                                </div>
                            </div>

                            <div className="lan-entry-profile-stats">
                                <div className="lan-entry-stat">
                                    <span>{strings.get('TS:LanPlayingAs')}</span>
                                    <strong>{meshSnapshot.self.name}</strong>
                                </div>
                                <div className="lan-entry-stat">
                                    <span>{strings.get('TS:LanConnection')}</span>
                                    <strong className="tone-good">{strings.get('TS:LanAvailable')}</strong>
                                </div>
                                <div className="lan-entry-stat">
                                    <span>{strings.get('TS:LanLastRoom')}</span>
                                    <strong>{latestRecentSession?.roomId ?? '--'}</strong>
                                </div>
                                <div className="lan-entry-stat">
                                    <span>{strings.get('TS:LanLastMode')}</span>
                                    <strong>{latestRecentSession?.modeLabel ?? strings.get('TS:LanNone')}</strong>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="lan-panel lan-entry-panel lan-entry-recent-panel">
                        <div className="lan-panel-header">
                            <h3>{strings.get('TS:LanRecent')}</h3>
                            {recentSessions.length ? <span>{strings.get('TS:LanRecentDesc', recentSessions.length)}</span> : null}
                        </div>
                        {recentSessions.length ? (
                            <List className="lan-entry-recent-list">
                                {recentSessions.map((record) => (
                                    <ListItem className="lan-entry-recent-item" key={record.gameId}>
                                        <div className="lan-entry-recent-item-top">
                                            <strong>{record.mapTitle}</strong>
                                            <span>{formatRecentTimestamp(record.timestamp)}</span>
                                        </div>
                                        <div className="lan-entry-recent-item-meta">
                                            <span className={`lan-entry-recent-chip role-${record.role}`}>{describeRecentRole(strings, record.role)}</span>
                                            <span>{record.modeLabel}</span>
                                            <span>{strings.get('TS:LanRoom', record.roomId)}</span>
                                            <span>{strings.get(record.mapOfficial ? 'TS:LanOfficialMap' : 'TS:LanCustomMap')}</span>
                                        </div>
                                        <div className="lan-entry-recent-item-members">
                                            {formatMemberSummary(strings, record)}
                                        </div>
                                    </ListItem>
                                ))}
                            </List>
                        ) : (
                            <div className="lan-entry-empty-state">
                                <p>{strings.get('TS:LanNoRecent')}</p>
                                <ol className="lan-steps">
                                    <li>{strings.get('TS:LanStepCreate')}</li>
                                    <li>{strings.get('TS:LanStepScan')}</li>
                                    <li>{strings.get('TS:LanStepReply')}</li>
                                </ol>
                            </div>
                        )}
                    </div>
                </div>
            ) : (
                <div className="lan-waiting-main">
                    {formProps ? (
                        <div className="lan-room-form-shell lan-room-form-shell-compact">
                            <SelectRevision.Provider value={refusals}>
                                <LobbyForm {...formProps} beforeChatContent={waitingStatusStrip} />
                            </SelectRevision.Provider>
                        </div>
                    ) : (
                        <div className="lan-panel lan-room-loading-panel lan-room-loading-panel-compact">
                            {strings.get('TS:LanReceiving')}
                        </div>
                    )}
                </div>
            )}

            {inviteDialogOpen ? (
                <div className="lan-dialog-overlay" onClick={() => setInviteDialogOpen(false)}>
                    <div className="lan-dialog" role="dialog" onClick={(event) => event.stopPropagation()}>
                        <div className="lan-dialog-header">
                            <h3>{strings.get('TS:LanInvite')}</h3>
                            <button type="button" className="lan-dialog-close" aria-label={strings.get('TS:Close')} onClick={() => setInviteDialogOpen(false)}/>
                        </div>
                        <div className="lan-dialog-body">
                            <div className="lan-dialog-grid">
                                <div className="lan-panel lan-code-panel">
                                    <div className="lan-panel-header">
                                        <h3><b className="lan-step">1</b>{strings.get('TS:LanInviteCode')}</h3>
                                        <span>{strings.get('TS:LanInviteCodeDesc')}</span>
                                    </div>
                                    <QrCodeCard strings={strings} title={strings.get('TS:LanInviteCode')} payloadText={meshSnapshot.activeQrPayloadText}/>
                                    <textarea
                                        className="lan-sdp-textarea"
                                        readOnly={true}
                                        value={meshSnapshot.activeQrPayloadText}
                                        data-lan-output="active-payload"
                                        placeholder={strings.get('TS:LanInviteCodeText')}
                                    />
                                    <div className="lan-actions">
                                        <button
                                            type="button"
                                            className="dialog-button"
                                            data-lan-action="create-or-invite"
                                            disabled={busy}
                                            onClick={() => {
                                                void handleCreateInvite();
                                            }}
                                        >
                                            {strings.get('TS:LanNewCode')}
                                        </button>
                                        <button
                                            type="button"
                                            className="dialog-button"
                                            disabled={!meshSnapshot.activeQrPayloadText}
                                            data-lan-action="copy-payload"
                                            onClick={() => {
                                                void handleCopyPayload();
                                            }}
                                        >
                                            {strings.get('TS:LanCopy')}
                                        </button>
                                        {clipboardHint ? <span className="lan-hint">{clipboardHint}</span> : null}
                                    </div>
                                </div>

                                <div className="lan-dialog-side">
                                    <QrScannerPanel
                                        strings={strings}
                                        step={2}
                                        title={strings.get('TS:LanReply')}
                                        description={strings.get('TS:LanReplyDesc')}
                                        onDetected={async (payloadText) => {
                                            await handleImportPayload(payloadText);
                                        }}
                                    />
                                    <div className="lan-panel lan-text-panel">
                                        <div className="lan-actions">
                                            <button
                                                type="button"
                                                className="dialog-button"
                                                data-lan-action="toggle-invite-manual"
                                                onClick={() => setShowAdvancedInvite((current) => !current)}
                                            >
                                                {strings.get(showAdvancedInvite ? 'TS:LanTextHide' : 'TS:LanTextShow')}
                                            </button>
                                        </div>
                                        {showAdvancedInvite ? (
                                            <>
                                                <textarea
                                                    className="lan-sdp-textarea"
                                                    value={manualResponsePayloadText}
                                                    data-lan-input="invite-response-payload"
                                                    onChange={(event) => setManualResponsePayloadText(event.target.value)}
                                                    placeholder={strings.get('TS:LanPasteReply')}
                                                />
                                                <div className="lan-actions">
                                                    <button
                                                        type="button"
                                                        className="dialog-button"
                                                        data-lan-action="import-invite-response"
                                                        disabled={busy}
                                                        onClick={() => {
                                                            void handleImportPayload(manualResponsePayloadText).catch(() => undefined);
                                                        }}
                                                    >
                                                        {strings.get('TS:LanImport')}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="dialog-button"
                                                        disabled={busy}
                                                        onClick={async () => {
                                                            try {
                                                                const text = await navigator.clipboard.readText();
                                                                setManualResponsePayloadText(text);
                                                                appendSystemMessage(strings.get('TS:LanPasted'));
                                                            }
                                                            catch {
                                                                appendSystemMessage(strings.get('TS:LanPasteFailed'));
                                                            }
                                                        }}
                                                    >
                                                        {strings.get('TS:LanPaste')}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="dialog-button"
                                                        disabled={!manualResponsePayloadText}
                                                        onClick={() => setManualResponsePayloadText('')}
                                                    >
                                                        {strings.get('TS:LanClear')}
                                                    </button>
                                                </div>
                                                {importError ? <p className="lan-join-hint">{importError}</p> : null}
                                            </>
                                        ) : (
                                            <p className="lan-join-hint">{strings.get('TS:LanTextHint')}</p>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ) : null}

            {joinDialogOpen ? (
                <div className="lan-dialog-overlay" onClick={() => setJoinDialogOpen(false)}>
                    <div className="lan-dialog lan-dialog-wide" role="dialog" onClick={(event) => event.stopPropagation()}>
                        <div className="lan-dialog-header">
                            <h3>{strings.get('TS:LanJoin')}</h3>
                            <button type="button" className="lan-dialog-close" aria-label={strings.get('TS:Close')} onClick={() => setJoinDialogOpen(false)}/>
                        </div>
                        <div className="lan-dialog-body">
                            <div className={`lan-dialog-grid${hasReplyCode ? '' : ' lan-dialog-grid-even'}`}>
                                {hasReplyCode ? (
                                    <div className="lan-panel lan-code-panel">
                                        <div className="lan-panel-header">
                                            <h3><b className="lan-step">2</b>{strings.get('TS:LanReplyCode')}</h3>
                                            <span>{strings.get('TS:LanReplyCodeDesc')}</span>
                                        </div>
                                        <QrCodeCard strings={strings} title={strings.get('TS:LanReplyCode')} payloadText={meshSnapshot.activeQrPayloadText}/>
                                        <textarea
                                            className="lan-sdp-textarea"
                                            readOnly={true}
                                            value={meshSnapshot.activeQrPayloadText}
                                            data-lan-output="active-payload"
                                            placeholder={strings.get('TS:LanReplyCodeText')}
                                        />
                                        <div className="lan-actions">
                                            <button
                                                type="button"
                                                className="dialog-button"
                                                disabled={!meshSnapshot.activeQrPayloadText}
                                                onClick={() => {
                                                    void handleCopyPayload();
                                                }}
                                            >
                                                {strings.get('TS:LanCopy')}
                                            </button>
                                            {clipboardHint ? <span className="lan-hint">{clipboardHint}</span> : null}
                                        </div>
                                    </div>
                                ) : null}

                                <div className="lan-dialog-side">
                                    <QrScannerPanel
                                        strings={strings}
                                        step={1}
                                        title={strings.get('TS:LanScan')}
                                        description={strings.get('TS:LanScanDesc')}
                                        onDetected={async (payloadText) => {
                                            await handleImportPayload(payloadText);
                                        }}
                                    />

                                    {hasReplyCode ? null : (
                                        <div className="lan-panel">
                                            <div className="lan-panel-header">
                                                <h3>{strings.get('TS:LanHowToJoin')}</h3>
                                            </div>
                                            <ol className="lan-steps">
                                                <li>{strings.get('TS:LanJoinStepScan')}</li>
                                                <li>{strings.get('TS:LanJoinStepReply')}</li>
                                                <li>{strings.get('TS:LanJoinStepDone')}</li>
                                            </ol>
                                        </div>
                                    )}

                                    <div className="lan-panel lan-text-panel">
                                        <div className="lan-panel-header">
                                            <h3>{strings.get('TS:LanFallback')}</h3>
                                            <span>{strings.get('TS:LanFallbackDesc')}</span>
                                        </div>
                                        <div className="lan-actions">
                                            <button
                                                type="button"
                                                className="dialog-button"
                                                data-lan-action="toggle-manual"
                                                onClick={() => setShowAdvancedJoin((current) => !current)}
                                            >
                                                {strings.get(showAdvancedJoin ? 'TS:LanTextHide' : 'TS:LanTextShow')}
                                            </button>
                                        </div>
                                        {showAdvancedJoin ? (
                                            <>
                                                <textarea
                                                    className="lan-sdp-textarea"
                                                    value={manualPayloadText}
                                                    data-lan-input="manual-payload"
                                                    onChange={(event) => setManualPayloadText(event.target.value)}
                                                    placeholder={strings.get('TS:LanPasteInvite')}
                                                />
                                                <div className="lan-actions">
                                                    <button
                                                        type="button"
                                                        className="dialog-button"
                                                        data-lan-action="import-payload"
                                                        disabled={busy}
                                                        onClick={() => {
                                                            void handleImportPayload().catch(() => undefined);
                                                        }}
                                                    >
                                                        {strings.get('TS:LanImport')}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="dialog-button"
                                                        disabled={busy}
                                                        onClick={() => {
                                                            void handlePastePayload();
                                                        }}
                                                    >
                                                        {strings.get('TS:LanPaste')}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        className="dialog-button"
                                                        disabled={!manualPayloadText}
                                                        onClick={() => setManualPayloadText('')}
                                                    >
                                                        {strings.get('TS:LanClear')}
                                                    </button>
                                                </div>
                                                {importError ? <p className="lan-join-hint">{importError}</p> : null}
                                            </>
                                        ) : null}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            ) : null}
        </div>
    );
};
