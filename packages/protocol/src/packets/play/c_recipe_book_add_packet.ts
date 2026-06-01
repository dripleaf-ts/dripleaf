import { type PacketReader, type PacketWriter, Codecs } from '../../buffer';
import { DataComponentPatchCodec } from '../../datatypes';
import { DripleafPacket, packetCodec } from '../DripleafPacket';

export type RecipeBookEntry = {
  id: number;
  body: Uint8Array;
  flags: number;
};

function skipHolderSet(reader: PacketReader): void {
	const rawCount = reader.readVarInt();
	if (rawCount === 0) {
		reader.readIdentifier();
	} else {
		const count = rawCount - 1;
		for (let i = 0; i < count; i++) reader.readVarInt();
	}
}

function skipOptionalIngredients(reader: PacketReader): void {
	// Optional<List<Ingredient>> - presence is VarInt(0=absent, 1=present)
	const presence = reader.readVarInt();
	if (presence === 0) return; // empty optional
	// List of HolderSet<Item>
	const count = reader.readVarInt();
	for (let i = 0; i < count; i++) skipHolderSet(reader);
}

function readEntry(reader: PacketReader): RecipeBookEntry {
	const id = reader.readVarInt();
	const bodyStart = reader.offset;
	skipRecipeDisplay(reader);
	reader.readVarInt(); // group (OptionalInt encoded as VarInt)
	reader.readVarInt(); // category (registry)
	skipOptionalIngredients(reader); // craftingRequirements
	const bodyEnd = reader.offset;
	const flags = reader.readByte();
	return {
		id,
		body: reader.bytes.slice(bodyStart, bodyEnd),
		flags,
	};
}

function writeEntry(writer: PacketWriter, entry: RecipeBookEntry) {
  writer.writeVarInt(entry.id);
  writer.writeBytes(entry.body);
  writer.writeByte(entry.flags);
}

function skipItemStackTemplate(reader: PacketReader) {
  const holderId = reader.readVarInt()
  if (holderId === 0) {
    reader.readString()
  }
  const count = reader.readVarInt()
  if (count <= 0) return
  DataComponentPatchCodec.decode(reader)
}

function skipSlotDisplay(reader: PacketReader) {
  const type = reader.readVarInt();
  // Registry order: 0=empty, 1=any_fuel, 2=with_any_potion, 3=only_with_component,
  // 4=item, 5=item_stack, 6=tag, 7=dyed, 8=smithing_trim, 9=with_remainder, 10=composite
  switch (type) {
    case 0: break; // empty - no data
    case 1: break; // any_fuel - no data
    case 2: skipSlotDisplay(reader); break; // with_any_potion - SlotDisplay
    case 3: skipSlotDisplay(reader); reader.readVarInt(); break; // only_with_component - SlotDisplay + DataComponentType
    case 4: {
      // item - Item holder (VarInt holderId, if 0 then string name)
      const holderId = reader.readVarInt();
      if (holderId === 0) reader.readString();
      break;
    }
    case 5: skipItemStackTemplate(reader); break; // item_stack - ItemStackTemplate
    case 6: reader.readIdentifier(); break; // tag - ResourceLocation
    case 7: skipSlotDisplay(reader); skipSlotDisplay(reader); break; // dyed - SlotDisplay + SlotDisplay
    case 8: skipSlotDisplay(reader); skipSlotDisplay(reader); reader.readVarInt(); break; // smithing_trim - SlotDisplay + SlotDisplay + TrimPattern holder
    case 9: skipSlotDisplay(reader); skipSlotDisplay(reader); break; // with_remainder - SlotDisplay + SlotDisplay
    case 10: {
      // composite - List<SlotDisplay>
      const len = reader.readVarInt();
      for (let i = 0; i < len; i++) skipSlotDisplay(reader);
      break;
    }
    default:
      // For unknown registry indices, we can't determine the format
      // so we skip nothing - this is a best-effort approach for protocol version mismatches
      break;
  }
}

function skipRecipeDisplay(reader: PacketReader) {
  const type = reader.readVarInt();
  if (type <= 4) {
    switch (type) {
      case 0: {
        const count = reader.readVarInt();
        for (let i = 0; i < count; i++) skipSlotDisplay(reader);
        skipSlotDisplay(reader);
        skipSlotDisplay(reader);
        break;
      }
      case 1: {
        reader.readVarInt();
        reader.readVarInt();
        const count = reader.readVarInt();
        for (let i = 0; i < count; i++) skipSlotDisplay(reader);
        skipSlotDisplay(reader);
        skipSlotDisplay(reader);
        break;
      }
      case 2: {
        skipSlotDisplay(reader);
        skipSlotDisplay(reader);
        skipSlotDisplay(reader);
        skipSlotDisplay(reader);
        reader.readVarInt();
        reader.readFloat();
        break;
      }
      case 3: {
        skipSlotDisplay(reader);
        skipSlotDisplay(reader);
        skipSlotDisplay(reader);
        break;
      }
      case 4: {
        skipSlotDisplay(reader);
        skipSlotDisplay(reader);
        skipSlotDisplay(reader);
        skipSlotDisplay(reader);
        skipSlotDisplay(reader);
        break;
      }
    }
  }
  // Unknown recipe display type - skip what we can
}

function skipIngredient(reader: PacketReader) {
  const type = reader.readVarInt();
  if (type === 0) {
    const count = reader.readVarInt();
    for (let i = 0; i < count; i++) reader.readVarInt();
  } else if (type === 1) {
    reader.readIdentifier();
  }
}

export class ClientboundRecipeBookAddPacket extends DripleafPacket {
  static readonly codec = packetCodec({
    encode(writer: PacketWriter, value: ClientboundRecipeBookAddPacket) {
      writer.writeArray(value.entries, entry => writeEntry(writer, entry));
      writer.writeBoolean(value.replace);
    },
decode(reader: PacketReader): ClientboundRecipeBookAddPacket {
		const entries = reader.readArray(() => readEntry(reader));
		const replace = reader.readBoolean();
		return new ClientboundRecipeBookAddPacket(entries, replace);
	},
  });

  constructor(
    public entries: RecipeBookEntry[],
    public replace: boolean,
  ) {
    super();
  }
}
