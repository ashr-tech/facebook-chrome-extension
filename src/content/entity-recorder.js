import { MessageType } from '../shared/constants.js';
import { sendRuntimeMessage } from './extension-context.js';

export class EntityRecorder {
  #lastSignature = null;

  record(entity) {
    if (!entity || entity.source !== 'graph' || !entity.audience) {
      return;
    }

    const signature = `${entity.id}:${entity.audience.count}`;

    if (signature === this.#lastSignature) {
      return;
    }

    this.#lastSignature = signature;

    sendRuntimeMessage({ type: MessageType.RECORD_ENTITY, entity }).catch(() => {
      this.#lastSignature = null;
    });
  }
}
