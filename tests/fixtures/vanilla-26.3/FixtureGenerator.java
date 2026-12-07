import io.netty.buffer.ByteBufUtil;
import io.netty.buffer.Unpooled;
import it.unimi.dsi.fastutil.ints.Int2ObjectArrayMap;
import net.minecraft.ChatFormatting;
import net.minecraft.SharedConstants;
import net.minecraft.core.RegistryAccess;
import net.minecraft.core.registries.BuiltInRegistries;
import net.minecraft.core.component.DataComponentMap;
import net.minecraft.core.component.DataComponents;
import net.minecraft.network.HashedPatchMap;
import net.minecraft.network.HashedStack;
import net.minecraft.network.RegistryFriendlyByteBuf;
import net.minecraft.network.chat.Component;
import net.minecraft.network.protocol.game.ClientboundSystemChatPacket;
import net.minecraft.network.protocol.game.ServerboundContainerClickPacket;
import net.minecraft.resources.RegistryOps;
import net.minecraft.server.Bootstrap;
import net.minecraft.util.HashOps;
import net.minecraft.world.inventory.ContainerInput;
import net.minecraft.world.item.ItemStack;
import net.minecraft.world.item.Items;

class FixtureGenerator {
    @SuppressWarnings("deprecation")
    public static void main(String[] args) {
        SharedConstants.tryDetectVersion();
        Bootstrap.bootStrap();

        var chat = Component.translatable(
                "chat.type.text", Component.literal("Alex").withStyle(ChatFormatting.AQUA), Component.literal("hello 🌱"))
            .withStyle(ChatFormatting.BOLD)
            .append(Component.literal("!").withStyle(style -> style.withBold(false).withItalic(true)));
        var registries = RegistryAccess.fromRegistryOfRegistries(BuiltInRegistries.REGISTRY);
        var buffer = new RegistryFriendlyByteBuf(Unpooled.buffer(), registries);
        ClientboundSystemChatPacket.STREAM_CODEC.encode(buffer, new ClientboundSystemChatPacket(chat, false));
        System.out.println("system_chat " + ByteBufUtil.hexDump(buffer));
        buffer.clear();

        var hashOps = RegistryOps.create(HashOps.CRC32C_INSTANCE, registries);
        HashedPatchMap.HashGenerator hash = component -> component.encodeValue(hashOps).getOrThrow().asInt();
        var damages = new Int2ObjectArrayMap<HashedStack>();
        Items.IRON_PICKAXE.builtInRegistryHolder().bindComponents(DataComponentMap.EMPTY);
        var held = new ItemStack(Items.IRON_PICKAXE);
        held.set(DataComponents.DAMAGE, 7);
        damages.put(5, HashedStack.create(held, hash));
        var carried = new ItemStack(Items.IRON_PICKAXE);
        carried.set(DataComponents.ENCHANTMENT_GLINT_OVERRIDE, true);
        var click = new ServerboundContainerClickPacket(
            2, 17, (short) 5, (byte) 0, ContainerInput.PICKUP, damages, HashedStack.create(carried, hash));
        ServerboundContainerClickPacket.STREAM_CODEC.encode(buffer, click);
        System.out.println("container_click " + ByteBufUtil.hexDump(buffer));
        buffer.release();
    }
}
