import React from 'react';
import { SelectRevision } from '@/gui/component/SelectRevision';
import { LobbyForm } from '@/gui/screen/mainMenu/lobby/component/LobbyForm';
import type { OnlineStatus } from '@/network/online/OnlineClient';
import type { OnlineErrorCode, RoomSummary } from '@/network/online/protocol';
import type { RoomNote } from '../roomNotes';
import { ConnectingPanel, RefusalPanel } from './ConnectionPanel';
import { CreateRoomDialog, type RoomDraft } from './CreateRoomDialog';
import { InviteDialog } from './InviteDialog';
import { EnterCodeDialog, RoomPasswordDialog } from './JoinRoomDialog';
import { NameDialog } from './NameDialog';
import { RoomBrowser } from './RoomBrowser';
import { RoomNotes } from './RoomNotes';

export interface Strings {
    get(key: string, ...args: any[]): string;
}

export type OnlineDialog =
    | { kind: 'name' }
    | { kind: 'create'; draft: RoomDraft; mapLabel: string }
    | { kind: 'code' }
    | { kind: 'password'; roomId: string; roomName: string; isWrong: boolean }
    | { kind: 'invite'; link: string };

export interface OnlineRoomView {
    id: string;
    isLocked: boolean;
    notes: RoomNote[];
    /** Properties of the LobbyForm. */
    form: any;
    /** Counts what the server said about the wishes of this player; a refused one must not stay on the screen. */
    revision: number;
}

export interface OnlineViewProps {
    strings: Strings;
    status: OnlineStatus;
    refusal?: OnlineErrorCode;
    isPasswordWrong: boolean;
    name: string;
    delayMillis?: number;
    rooms: readonly RoomSummary[];
    selectedRoomId?: string;
    room?: OnlineRoomView;
    dialog?: OnlineDialog;
    onConnect: (password?: string) => void;
    onReload: () => void;
    onRename: (name: string) => string;
    onSelectRoom: (roomId: string) => void;
    onJoin: (roomId: string, password?: string) => void;
    onDraftChange: (draft: RoomDraft) => void;
    onChangeMap: () => void;
    onCreate: () => void;
    onCloseDialog: () => void;
}

export const OnlineView: React.FC<OnlineViewProps> = (props) => (
    <div className="lobby-form lan-setup-form online-form" data-lan-view={props.room ? 'waiting' : 'entry'}>
        {renderPage(props)}
        {renderDialog(props)}
    </div>
);

function renderPage({ room, refusal, ...props }: OnlineViewProps): React.ReactNode {
    const { strings, status } = props;
    if (room) {
        // Its chat takes the focus as soon as it is there; a dialog over it must keep it.
        return (
            <div className="lan-waiting-main" inert={props.dialog !== undefined}>
                <div className="lan-room-form-shell lan-room-form-shell-compact">
                    <SelectRevision.Provider value={room.revision}>
                        <LobbyForm
                            {...room.form}
                            beforeChatContent={<RoomNotes strings={strings} roomId={room.id} isLocked={room.isLocked} notes={room.notes}/>}
                        />
                    </SelectRevision.Provider>
                </div>
                {status === 'online' ? null : (
                    <div className="lan-dialog-overlay online-overlay"><ConnectingPanel strings={strings} isBack={true}/></div>
                )}
            </div>
        );
    }
    if (refusal) {
        return <RefusalPanel strings={strings} reason={refusal} isPasswordWrong={props.isPasswordWrong} onConnect={props.onConnect} onReload={props.onReload}/>;
    }
    if (status !== 'online') {
        return <ConnectingPanel strings={strings} isBack={status === 'reconnecting'}/>;
    }
    return (
        <RoomBrowser
            strings={strings}
            name={props.name}
            delayMillis={props.delayMillis}
            rooms={props.rooms}
            selectedRoomId={props.selectedRoomId}
            onRename={props.onRename}
            onSelect={props.onSelectRoom}
            onJoin={props.onJoin}
        />
    );
}

function renderDialog({ strings, room, dialog, ...props }: OnlineViewProps): React.ReactNode {
    switch (dialog?.kind) {
        case 'name': {
            const answer = (name: string) => {
                props.onRename(name);
                props.onCloseDialog();
            };
            return <NameDialog strings={strings} name={props.name} onSubmit={answer} onClose={() => answer(props.name)}/>;
        }
        case 'create':
            return (
                <CreateRoomDialog
                    strings={strings}
                    initialDraft={dialog.draft}
                    mapLabel={dialog.mapLabel}
                    onChange={props.onDraftChange}
                    onChangeMap={props.onChangeMap}
                    onSubmit={props.onCreate}
                    onClose={props.onCloseDialog}
                />
            );
        case 'code':
            return <EnterCodeDialog strings={strings} onSubmit={props.onJoin} onClose={props.onCloseDialog}/>;
        case 'password':
            return (
                <RoomPasswordDialog
                    strings={strings}
                    roomName={dialog.roomName}
                    isWrong={dialog.isWrong}
                    onSubmit={(password) => props.onJoin(dialog.roomId, password)}
                    onClose={props.onCloseDialog}
                />
            );
        case 'invite':
            return room && <InviteDialog strings={strings} roomId={room.id} link={dialog.link} isLocked={room.isLocked} onClose={props.onCloseDialog}/>;
        default:
            return undefined;
    }
}
