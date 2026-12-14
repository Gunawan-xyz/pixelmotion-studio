import java.io.*;
import java.lang.reflect.*;
import java.util.*;

public class Export {
    static Object enumVal(String cls, String name) throws Exception {
        return Enum.valueOf((Class<Enum>) Class.forName(cls), name);
    }
    public static void main(String[] args) throws Exception {
        File input = new File(args[0]);
        File outDir = new File(args[1]); outDir.mkdirs();
        long t0 = System.nanoTime();
        Class<?> deskCls = Class.forName("android.content.Desk");
        Object desk = deskCls.getField("INSTANCE").get(null);
        Object context = deskCls.getMethod("getContext").invoke(desk);
        Class<?> ctxCls = Class.forName("android.content.Context");
        Class<?> storeCls = Class.forName("app.absentmotion.library.ProjectStore");
        Object store = storeCls.getConstructor(ctxCls).newInstance(context);
        Class<?> importerCls = Class.forName("app.absentmotion.library.Importer");
        Object companion = importerCls.getField("Companion").get(null);
        Object importer = companion.getClass().getMethod("forApp", ctxCls, storeCls, Boolean.class)
                .invoke(companion, context, store, null);
        Class<?> fn0 = Class.forName("kotlin.jvm.functions.Function0");
        Object supplier = Proxy.newProxyInstance(Export.class.getClassLoader(), new Class<?>[]{fn0},
            (p, m, a) -> { if (m.getName().equals("invoke")) return new FileInputStream(input);
                           throw new UnsupportedOperationException(m.getName()); });
        List<?> reports = (List<?>) importerCls.getMethod("import", fn0).invoke(importer, supplier);
        Object report = reports.get(0);
        String id = (String) report.getClass().getMethod("getId").invoke(report);
        System.out.println("imported " + id + " sections=" + report.getClass().getMethod("getSections").invoke(report));
        Method load = null;
        for (Method m : storeCls.getMethods()) if (m.getName().startsWith("load-")) load = m;
        Object sceneNode = load.invoke(store, id);
        long tImport = System.nanoTime();

        Class<?> engineThreadCls = Class.forName("app.absentmotion.engine.EngineThread");
        Object engine = engineThreadCls.getConstructor(int.class, ctxCls,
                Class.forName("kotlin.jvm.functions.Function0"), int.class,
                Class.forName("kotlin.jvm.internal.DefaultConstructorMarker"))
                .newInstance(0xff000000, context, null, 4, null);
        Class<?> folderCls = Class.forName("app.absentmotion.export.FolderExport");
        Object folder = folderCls.getConstructor(File.class).newInstance(outDir);
        Class<?> exporterCls = Class.forName("app.absentmotion.export.Exporter");
        Class<?> marker = Class.forName("kotlin.jvm.internal.DefaultConstructorMarker");
        Class<?> exportStoreCls = Class.forName("app.absentmotion.export.ExportStore");
        Class<?> mediaAccessCls = Class.forName("app.absentmotion.library.MediaAccess");
        Object exporter = exporterCls.getConstructor(ctxCls, engineThreadCls, exportStoreCls,
                mediaAccessCls, exportStoreCls, exportStoreCls, exportStoreCls, exportStoreCls,
                int.class, marker)
            .newInstance(context, engine, folder, null, null, null, null, null, 248, null);

        Class<?> settingsCls = Class.forName("app.absentmotion.export.ExportSettings");
        Object settings = settingsCls.getConstructor(int.class, int.class,
                Class.forName("app.absentmotion.export.Codec"), float.class,
                Class.forName("app.absentmotion.export.ImageKind"), int.class, int.class,
                Class.forName("app.absentmotion.export.FrameInterpolation"),
                Class.forName("app.absentmotion.export.Container"),
                Class.forName("app.absentmotion.export.AudioSettings"),
                Class.forName("app.absentmotion.export.AudioFormat"),
                Class.forName("app.absentmotion.export.SmoothLevel"),
                Class.forName("app.absentmotion.export.MotionBlur"),
                int.class, boolean.class, boolean.class, int.class, marker)
            .newInstance(Integer.parseInt(args[2]), Integer.parseInt(args[3]), enumVal("app.absentmotion.export.Codec", "H264"), 1.0f,
                null, 0, 0, null, null, null, null, null, null, 0, false, false, 65524, null);

        Class<?> fn1 = Class.forName("kotlin.jvm.functions.Function1");
        Object progress = Proxy.newProxyInstance(Export.class.getClassLoader(), new Class<?>[]{fn1},
            (p, m, a) -> { if (m.getName().equals("invoke")) {
                               System.out.println("progress " + a[0]); System.out.flush();
                               return kotlinUnit(); }
                           throw new UnsupportedOperationException(m.getName()); });

        Method exportDefault = null;
        for (Method m : exporterCls.getMethods()) if (m.getName().contains("$default")) {
            if (m.getParameterCount() == 13) exportDefault = m;
        }
        final Method exp = exportDefault;
        Class<?> fn2 = Class.forName("kotlin.jvm.functions.Function2");
        Object block = Proxy.newProxyInstance(Export.class.getClassLoader(), new Class<?>[]{fn2},
            (p, m, a) -> {
                if (!m.getName().equals("invoke")) throw new UnsupportedOperationException(m.getName());
                Object continuation = a[1];
                return exp.invoke(null, exporter,
                    enumVal("app.absentmotion.export.ExportKind", "Video"),
                    sceneNode, settings, 0, "ours", null, null, false, progress, continuation, 224, null);
            });
        Class<?> builders = Class.forName("kotlinx.coroutines.BuildersKt");
        Method runBlocking = null;
        for (Method m : builders.getMethods()) if (m.getName().equals("runBlocking")) runBlocking = m;
        long tExportStart = System.nanoTime();
        Object emptyCtx = Class.forName("kotlin.coroutines.EmptyCoroutineContext")
                .getField("INSTANCE").get(null);
        Object result = runBlocking.invoke(null, emptyCtx, block);
        long tEnd = System.nanoTime();
        System.out.println("result=" + result);
        System.out.printf("importMs=%d exportMs=%d%n",
            (tImport - t0) / 1_000_000, (tEnd - tExportStart) / 1_000_000);
        System.out.println("outFiles=" + Arrays.toString(outDir.list()));
        System.exit(0);
    }
    static Object kotlinUnit() throws Exception {
        return Class.forName("kotlin.Unit").getField("INSTANCE").get(null);
    }
}
